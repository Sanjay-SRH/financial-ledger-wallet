import { randomInt } from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { getUser } from './users.js';
import { getSystemWallet } from './system.js';
import { writeAudit } from './auth.js';

const WALLET_COLUMNS = 'id, user_id, account_number, currency, balance_minor, created_at';

// A 12-digit account number that does not start with 0. It is random, not a counter,
// so one number does not let anyone guess the others.
function newAccountNumber(db) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const number = `${randomInt(1, 10)}${String(randomInt(0, 100_000_000_000)).padStart(11, '0')}`;
    if (!db.prepare('SELECT 1 FROM wallets WHERE account_number = ?').get(number)) return number;
  }
  throw new HttpError(500, 'INTERNAL_ERROR', 'Could not create an account number');
}

// Returns the wallet, or null. System wallets are never returned.
export function getWallet(db, id) {
  return db.prepare(`SELECT ${WALLET_COLUMNS} FROM wallets WHERE id = ? AND kind = 'user'`).get(id) ?? null;
}

export function listWallets(db, { userId, limit }) {
  if (userId === null) {
    return db.prepare(`SELECT ${WALLET_COLUMNS} FROM wallets WHERE kind = 'user' ORDER BY id LIMIT ?`).all(limit);
  }
  return db
    .prepare(`SELECT ${WALLET_COLUMNS} FROM wallets WHERE kind = 'user' AND user_id = ? ORDER BY id LIMIT ?`)
    .all(userId, limit);
}

// Initial funding is a double-entry transaction: DEBIT the system wallet, CREDIT the user's wallet.
// Call it inside a transaction.
function fundWallet(db, walletId, currency, amount) {
  const system = getSystemWallet(db, currency);
  if (system.balance_minor - amount < -Number.MAX_SAFE_INTEGER) {
    throw new HttpError(422, 'LIMIT_EXCEEDED', 'The system wallet cannot fund this amount');
  }
  const transactionId = db.prepare("INSERT INTO transactions (type, note) VALUES ('initial_funding', ?)").run('Initial funding').lastInsertRowid;
  const addEntry = db.prepare(
    'INSERT INTO ledger_entries (transaction_id, wallet_id, direction, amount_minor) VALUES (?, ?, ?, ?)',
  );
  addEntry.run(transactionId, system.id, 'DEBIT', amount);
  addEntry.run(transactionId, walletId, 'CREDIT', amount);
  db.prepare('UPDATE wallets SET balance_minor = balance_minor - ? WHERE id = ?').run(amount, system.id);
  db.prepare('UPDATE wallets SET balance_minor = balance_minor + ? WHERE id = ?').run(amount, walletId);
  return transactionId;
}

// Creates a wallet with a zero balance and, if fundingMinor is given, funds it in the same transaction.
export function createWallet(db, { userId, currency, fundingMinor = null }) {
  const create = db.transaction(() => {
    if (!getUser(db, userId)) throw new HttpError(404, 'USER_NOT_FOUND', 'No user with this id');
    if (db.prepare('SELECT 1 FROM wallets WHERE user_id = ? AND currency = ?').get(userId, currency)) {
      throw new HttpError(409, 'WALLET_EXISTS', `This user already has a ${currency} wallet`);
    }
    const id = db
      .prepare('INSERT INTO wallets (user_id, account_number, currency) VALUES (?, ?, ?)')
      .run(userId, newAccountNumber(db), currency).lastInsertRowid;
    if (fundingMinor !== null) fundWallet(db, id, currency, fundingMinor);
    return getWallet(db, id);
  });
  return create.immediate();
}

// Ledger entries of one wallet, newest first. beforeId is the cursor: only entries with a smaller id.
// Returns the entries and the cursor for the next page (null when there is no more).
export function getLedger(db, walletId, { limit, beforeId }) {
  if (!getWallet(db, walletId)) throw new HttpError(404, 'WALLET_NOT_FOUND', 'No wallet with this id');
  const rows = db
    .prepare(
      `SELECT le.id, le.transaction_id, t.type AS transaction_type, le.direction, le.amount_minor, le.created_at
       FROM ledger_entries le
       JOIN transactions t ON t.id = le.transaction_id
       WHERE le.wallet_id = ? AND (? IS NULL OR le.id < ?)
       ORDER BY le.id DESC
       LIMIT ?`,
    )
    .all(walletId, beforeId, beforeId, limit + 1);
  const hasMore = rows.length > limit;
  const entries = hasMore ? rows.slice(0, limit) : rows;
  return { entries, next_before_id: hasMore ? entries[entries.length - 1].id : null };
}

// Creates a wallet on behalf of the logged-in user or administrator (FR-1.2, FR-1.4, NFR-10).
//   - A normal user can only create a wallet for themselves, and never with funding.
//   - An administrator can create one for any user, with initial funding. When the administrator
//     does something for someone else or funds a wallet, it is written to the audit log (FR-9.5).
// userId is optional: without it the wallet is for the logged-in user.
export function createWalletAs(db, { actor, userId = null, currency, fundingMinor = null }) {
  const targetId = userId ?? actor.id;
  const isAdmin = actor.role === 'admin';
  if (!isAdmin && targetId !== actor.id) {
    throw new HttpError(403, 'FORBIDDEN', 'You can only create a wallet for yourself');
  }
  if (!isAdmin && fundingMinor !== null) {
    throw new HttpError(403, 'FORBIDDEN', 'Only an administrator can fund a wallet');
  }
  return db
    .transaction(() => {
      const wallet = createWallet(db, { userId: targetId, currency, fundingMinor });
      if (isAdmin && (targetId !== actor.id || fundingMinor !== null)) {
        writeAudit(db, {
          event: 'ADMIN_WALLET_CREATED',
          actorUserId: actor.id,
          subject: `wallet ${wallet.id}`,
          detail: `user ${targetId}, ${currency}, funding ${fundingMinor ?? 0}`,
        });
      }
      return wallet;
    })
    .immediate();
}

// An administrator adds money to an existing user wallet (FR-1.4, FR-9.4). The money does not appear
// from nowhere: the system wallet of the currency is debited and the user's wallet is credited in one
// ledger transaction, so the total across all wallets stays zero. The balance is never edited directly.
export function fundExistingWallet(db, { adminId, walletId, amountMinor }) {
  return db
    .transaction(() => {
      const wallet = db
        .prepare("SELECT id, currency, balance_minor FROM wallets WHERE id = ? AND kind = 'user'")
        .get(walletId);
      if (!wallet) throw new HttpError(404, 'WALLET_NOT_FOUND', 'No wallet with this id');
      if (wallet.balance_minor + amountMinor > Number.MAX_SAFE_INTEGER) {
        throw new HttpError(422, 'LIMIT_EXCEEDED', 'The wallet cannot hold this amount');
      }
      const transactionId = fundWallet(db, wallet.id, wallet.currency, amountMinor);
      writeAudit(db, {
        event: 'ADMIN_WALLET_FUNDED',
        actorUserId: adminId,
        subject: `wallet ${wallet.id}`,
        detail: `${amountMinor} ${wallet.currency}, transaction ${transactionId}`,
      });
      return { wallet: getWallet(db, wallet.id), funding_transaction_id: Number(transactionId) };
    })
    .immediate();
}
