import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { MIGRATIONS_DIR } from '../src/config.js';
import {
  createTestDb,
  insertUser,
  insertWallet,
  insertTransaction,
  insertEntry,
} from '../test-support/helpers.js';

function tableNames(db) {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
}
// Testing whether the database migration creates all the required tables or not.
test('migration creates the core tables', () => {
  const db = createTestDb();
  const tables = tableNames(db);
  for (const name of ['users', 'wallets', 'transactions', 'ledger_entries', 'idempotency_keys']) {
    assert.ok(tables.includes(name), `missing table ${name}`);
  }
});

// Testing whether the migration is idempotent,
// meaning running it multiple times should not apply any changes after the first run.
test('running migrations twice applies nothing the second time', () => {
  const db = openDatabase(':memory:');
  assert.deepEqual(migrate(db, MIGRATIONS_DIR), ['001_core.sql']);
  assert.deepEqual(migrate(db, MIGRATIONS_DIR), []);
});

// Testing whether foreign key constraints are enforced in the database.
test('foreign keys are enforced', () => {
  const db = createTestDb();
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
  assert.throws(() => insertWallet(db, { userId: 999, accountNumber: 'ACC1' }), /FOREIGN KEY/);
});

// Testing whether the ledger entry amount must be greater than zero.
test('ledger entry amount must be greater than zero', () => {
  const db = createTestDb();
  const walletId = insertWallet(db, { userId: insertUser(db), accountNumber: 'ACC1' });
  const transactionId = insertTransaction(db);
  for (const amount of [0, -100]) {
    assert.throws(
      () => insertEntry(db, { transactionId, walletId, direction: 'DEBIT', amount }),
      /CHECK constraint/,
    );
  }
});

// Testing whether the ledger entry direction must be either DEBIT or CREDIT.
test('ledger entry direction must be DEBIT or CREDIT', () => {
  const db = createTestDb();
  const walletId = insertWallet(db, { userId: insertUser(db), accountNumber: 'ACC1' });
  const transactionId = insertTransaction(db);
  assert.throws(
    () => insertEntry(db, { transactionId, walletId, direction: 'SIDEWAYS', amount: 100 }),
    /CHECK constraint/,
  );
});

// Testing whether ledger entries cannot be updated or deleted, ensuring the ledger remains append-only.
test('ledger entries cannot be updated or deleted (FR-4)', () => {
  const db = createTestDb();
  const walletId = insertWallet(db, { userId: insertUser(db), accountNumber: 'ACC1' });
  const transactionId = insertTransaction(db);
  const entryId = insertEntry(db, { transactionId, walletId, direction: 'CREDIT', amount: 500 });

  assert.throws(
    () => db.prepare('UPDATE ledger_entries SET amount_minor = 1 WHERE id = ?').run(entryId),
    /append-only/,
  );
  assert.throws(
    () => db.prepare('DELETE FROM ledger_entries WHERE id = ?').run(entryId),
    /append-only/,
  );
  assert.equal(db.prepare('SELECT amount_minor FROM ledger_entries WHERE id = ?').get(entryId).amount_minor, 500);
});

// Testing whether transactions cannot be updated or deleted, ensuring the transaction history remains append-only.
test('transactions cannot be updated or deleted (FR-4)', () => {
  const db = createTestDb();
  const transactionId = insertTransaction(db);
  assert.throws(
    () => db.prepare("UPDATE transactions SET note = 'edited' WHERE id = ?").run(transactionId),
    /append-only/,
  );
  assert.throws(
    () => db.prepare('DELETE FROM transactions WHERE id = ?').run(transactionId),
    /append-only/,
  );
});

// Testing whether a user wallet cannot have a negative balance, while a system wallet can.
test('a user wallet can never go below zero, but a system wallet can', () => {
  const db = createTestDb();
  const userId = insertUser(db);
  const walletId = insertWallet(db, { userId, accountNumber: 'ACC1', balance: 100 });
  assert.throws(
    () => db.prepare('UPDATE wallets SET balance_minor = -1 WHERE id = ?').run(walletId),
    /CHECK constraint/,
  );

  const systemUserId = insertUser(db, 'system@example.com', 'System');
  assert.doesNotThrow(() =>
    insertWallet(db, { userId: systemUserId, accountNumber: 'SYS1', kind: 'system', balance: -5000 }),
  );
});

// Testing whether a user can have only one wallet per currency, ensuring uniqueness of wallets for each user and currency combination.
test('a user can have only one wallet per currency', () => {
  const db = createTestDb();
  const userId = insertUser(db);
  insertWallet(db, { userId, accountNumber: 'ACC1', currency: 'INR' });
  assert.throws(() => insertWallet(db, { userId, accountNumber: 'ACC2', currency: 'INR' }), /UNIQUE/);
  assert.doesNotThrow(() => insertWallet(db, { userId, accountNumber: 'ACC3', currency: 'USD' }));
});

// Testing whether a transaction can be reversed only once,
// ensuring that a reversal transaction cannot be applied multiple times to the same original transaction.
test('a transaction can be reversed only once', () => {
  const db = createTestDb();
  const original = insertTransaction(db, 'transfer');
  insertTransaction(db, 'reversal', original);
  assert.throws(() => insertTransaction(db, 'reversal', original), /UNIQUE/);
});

// Testing whether reversal type and reverses_id must go together,
// ensuring that a reversal transaction must reference an original transaction and vice versa.
test('reversal type and reverses_id must go together', () => {
  const db = createTestDb();
  const original = insertTransaction(db, 'transfer');
  assert.throws(() => insertTransaction(db, 'reversal', null), /CHECK constraint/);
  assert.throws(() => insertTransaction(db, 'transfer', original), /CHECK constraint/);
});

// Testing whether an idempotency key can be stored only once, ensuring that duplicate keys cannot be inserted into the database.
test('an idempotency key can be stored only once', () => {
  const db = createTestDb();
  const insert = db.prepare('INSERT INTO idempotency_keys (key, request_hash) VALUES (?, ?)');
  insert.run('key-1', 'hash-a');
  assert.throws(() => insert.run('key-1', 'hash-b'), /UNIQUE|PRIMARY KEY/);
});