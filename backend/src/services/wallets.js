import { randomInt } from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { getUser } from './users.js';
import { getSystemWallet } from './system.js';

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
