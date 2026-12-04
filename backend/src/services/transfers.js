import crypto from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { notifyTransferCompleted, notifyTransferFailed } from './notifications.js';

const WALLET_COLUMNS = 'id, user_id, account_number, currency, balance_minor';

// Refusals that notify the user who started the transfer (FR-10.2). Others (a missing login, a wallet
// that is not theirs, a key conflict, a busy database) are not about the money, so nobody is notified.

const NOTIFY_ON_FAILURE = new Set(['WALLET_NOT_FOUND', 'SAME_ACCOUNT', 'CURRENCY_MISMATCH', 'INSUFFICIENT_FUNDS', 'LIMIT_EXCEEDED']);

// SHA-256 of the transfer fields written in a fixed order (ADR-0001). It is computed from the
// parsed values, so spaces and the field order of the client's JSON do not change it, but any
// change to the sender, receiver, amount or note does.
export function hashTransferRequest({ fromAccountNumber, toAccountNumber, amountMinor, note }) {
  const canonical = JSON.stringify({
    amount_minor: amountMinor,
    from_account_number: fromAccountNumber,
    note: note ?? null,
    to_account_number: toAccountNumber,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

// A user wallet by its account number. System wallets are never found this way.
function findUserWallet(db, accountNumber) {
  return db.prepare(`SELECT ${WALLET_COLUMNS} FROM wallets WHERE account_number = ? AND kind = 'user'`).get(accountNumber);
}

// The transfer as the API shows it, built from the ledger entries of the transaction.
function transferView(db, transactionId) {
  const transaction = db.prepare('SELECT id, note, created_at FROM transactions WHERE id = ?').get(transactionId);
  const entries = db
    .prepare(
      `SELECT le.direction, le.amount_minor, w.account_number, w.currency
         FROM ledger_entries le JOIN wallets w ON w.id = le.wallet_id
        WHERE le.transaction_id = ?`,
    )
    .all(transactionId);
  const debit = entries.find((e) => e.direction === 'DEBIT');
  const credit = entries.find((e) => e.direction === 'CREDIT');
  return {
    id: transaction.id,
    type: 'transfer',
    from_account_number: debit.account_number,
    to_account_number: credit.account_number,
    currency: debit.currency,
    amount_minor: debit.amount_minor,
    note: transaction.note,
    created_at: transaction.created_at,
  };
}

// Moves money from the sender's wallet to the receiver's wallet (FR-2, FR-3).
// Everything happens in ONE transaction that takes the write lock first (BEGIN IMMEDIATE, ADR-0002):
//   1. find the sender and check that it belongs to the logged-in user
//   2. look up the idempotency key (each user has their own keys): same key and same request returns the stored answer,
//      same key and a different request is a conflict (ADR-0001)
//   3. check the business rules; any failure writes nothing, and no key is stored
//   4. write the transaction, one DEBIT and one CREDIT entry, both balances, the two notifications
//      (FR-10.1) and the key together
// A refused transfer rolls back, and then only the user who started it gets a notification (FR-10.2).
// Returns { status, body }. Throws HttpError when the transfer is refused.
export function createTransfer(db, { userId, idempotencyKey, fromAccountNumber, toAccountNumber, amountMinor, note = null }) {
  const requestHash = hashTransferRequest({ fromAccountNumber, toAccountNumber, amountMinor, note });

  const run = db.transaction(() => {
    const from = findUserWallet(db, fromAccountNumber);
    if (!from) throw new HttpError(404, 'WALLET_NOT_FOUND', 'The sender wallet does not exist');
    // Checked before the key lookup, so nobody can read another user's stored answer.
    if (from.user_id !== userId) {
      throw new HttpError(403, 'FORBIDDEN', 'You can only send money from your own wallet');
    }

    const stored = db
      .prepare('SELECT request_hash, response_code, response_body FROM idempotency_keys WHERE user_id = ? AND key = ?')
      .get(userId, idempotencyKey);
    if (stored) {
      if (stored.request_hash !== requestHash) {
        throw new HttpError(409, 'IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was already used for a different request');
      }
      return { status: stored.response_code, body: JSON.parse(stored.response_body) };
    }

    const to = findUserWallet(db, toAccountNumber);
    if (!to) throw new HttpError(404, 'WALLET_NOT_FOUND', 'The receiver wallet does not exist');
    if (to.id === from.id) throw new HttpError(422, 'SAME_ACCOUNT', 'Sender and receiver must be different wallets');
    if (to.currency !== from.currency) {
      throw new HttpError(422, 'CURRENCY_MISMATCH', `Cannot send ${from.currency} to a ${to.currency} wallet`);
    }
    // The balance is read inside the transaction, after the write lock is held.
    if (from.balance_minor < amountMinor) {
      throw new HttpError(422, 'INSUFFICIENT_FUNDS', 'The sender balance is too low for this transfer');
    }
    if (to.balance_minor + amountMinor > Number.MAX_SAFE_INTEGER) {
      throw new HttpError(422, 'LIMIT_EXCEEDED', 'The receiver wallet cannot hold this amount');
    }

    const transactionId = db
      .prepare("INSERT INTO transactions (type, note) VALUES ('transfer', ?)")
      .run(note).lastInsertRowid;
    const addEntry = db.prepare(
      'INSERT INTO ledger_entries (transaction_id, wallet_id, direction, amount_minor) VALUES (?, ?, ?, ?)',
    );
    addEntry.run(transactionId, from.id, 'DEBIT', amountMinor);
    addEntry.run(transactionId, to.id, 'CREDIT', amountMinor);
    db.prepare('UPDATE wallets SET balance_minor = balance_minor - ? WHERE id = ?').run(amountMinor, from.id);
    db.prepare('UPDATE wallets SET balance_minor = balance_minor + ? WHERE id = ?').run(amountMinor, to.id);

    const body = transferView(db, transactionId);
    // Same transaction as the money, so a rolled-back transfer leaves no notification (FR-10.1)
    notifyTransferCompleted(db, { transferId: body.id, from, to, amountMinor });
    db.prepare(
      "INSERT INTO idempotency_keys (user_id, key, request_hash, status, response_code, response_body) VALUES (?, ?, ?, 'completed', 201, ?)",
    ).run(userId, idempotencyKey, requestHash, JSON.stringify(body));
    return { status: 201, body };
  });

  try {
    return run.immediate();
  } catch (err) {
    // The write lock could not be taken within the busy timeout. The client may retry
    // with the same key, because transfers are idempotent.
    if (err?.code === 'SQLITE_BUSY') {
      throw new HttpError(503, 'DATABASE_BUSY', 'The server is busy. Retry with the same Idempotency-Key');
    }
    if (err instanceof HttpError && NOTIFY_ON_FAILURE.has(err.code)) {
      notifyTransferFailed(db, { userId, fromAccountNumber, toAccountNumber, amountMinor, reason: err.message });
    }
    throw err;
  }
}

// One transfer, for the sender, the receiver or an administrator (FR-8.3). Anyone else gets 404.
export function getTransfer(db, { userId, role, id }) {
  const transaction = db.prepare("SELECT id FROM transactions WHERE id = ? AND type = 'transfer'").get(id);
  const notFound = new HttpError(404, 'TRANSFER_NOT_FOUND', 'No transfer with this id');
  if (!transaction) throw notFound;
  if (role !== 'admin') {
    const involved = db
      .prepare(
        `SELECT 1 FROM ledger_entries le JOIN wallets w ON w.id = le.wallet_id
          WHERE le.transaction_id = ? AND w.user_id = ?`,
      )
      .get(id, userId);
    if (!involved) throw notFound;
  }
  return transferView(db, id);
}
