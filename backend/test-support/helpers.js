import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { MIGRATIONS_DIR } from '../src/config.js';

// A fresh, empty, fully migrated in-memory database. Every test gets its own.
export function createTestDb() {
  const db = openDatabase(':memory:');
  migrate(db, MIGRATIONS_DIR);
  return db;
}

// Small insert helpers so tests stay short.
export function insertUser(db, email = 'alice@example.com', name = 'Alice') {
  return db.prepare('INSERT INTO users (name, email) VALUES (?, ?)').run(name, email).lastInsertRowid;
}

export function insertWallet(db, { userId, accountNumber, currency = 'INR', kind = 'user', balance = 0 }) {
  return db
    .prepare(
      'INSERT INTO wallets (user_id, account_number, currency, kind, balance_minor) VALUES (?, ?, ?, ?, ?)',
    )
    .run(userId, accountNumber, currency, kind, balance).lastInsertRowid;
}

export function insertTransaction(db, type = 'transfer', reversesId = null) {
  return db.prepare('INSERT INTO transactions (type, reverses_id) VALUES (?, ?)').run(type, reversesId)
    .lastInsertRowid;
}

export function insertEntry(db, { transactionId, walletId, direction, amount }) {
  return db
    .prepare(
      'INSERT INTO ledger_entries (transaction_id, wallet_id, direction, amount_minor) VALUES (?, ?, ?, ?)',
    )
    .run(transactionId, walletId, direction, amount).lastInsertRowid;
}
