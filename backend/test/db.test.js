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

test('migration creates the core tables', () => {
  const db = createTestDb();
  const tables = tableNames(db);
  for (const name of ['users', 'wallets', 'transactions', 'ledger_entries', 'idempotency_keys']) {
    assert.ok(tables.includes(name), `missing table ${name}`);
  }
});

test('running migrations twice applies nothing the second time', () => {
  const db = openDatabase(':memory:');
  assert.deepEqual(migrate(db, MIGRATIONS_DIR), ['001_core.sql', '002_auth.sql', '003_registration.sql', '004_security_fixes.sql']);
  assert.deepEqual(migrate(db, MIGRATIONS_DIR), []);
});

test('foreign keys are enforced', () => {
  const db = createTestDb();
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
  assert.throws(() => insertWallet(db, { userId: 999, accountNumber: 'ACC1' }), /FOREIGN KEY/);
});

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

test('ledger entry direction must be DEBIT or CREDIT', () => {
  const db = createTestDb();
  const walletId = insertWallet(db, { userId: insertUser(db), accountNumber: 'ACC1' });
  const transactionId = insertTransaction(db);
  assert.throws(
    () => insertEntry(db, { transactionId, walletId, direction: 'SIDEWAYS', amount: 100 }),
    /CHECK constraint/,
  );
});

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

test('a user can have only one wallet per currency', () => {
  const db = createTestDb();
  const userId = insertUser(db);
  insertWallet(db, { userId, accountNumber: 'ACC1', currency: 'INR' });
  assert.throws(() => insertWallet(db, { userId, accountNumber: 'ACC2', currency: 'INR' }), /UNIQUE/);
  assert.doesNotThrow(() => insertWallet(db, { userId, accountNumber: 'ACC3', currency: 'USD' }));
});

test('a transaction can be reversed only once', () => {
  const db = createTestDb();
  const original = insertTransaction(db, 'transfer');
  insertTransaction(db, 'reversal', original);
  assert.throws(() => insertTransaction(db, 'reversal', original), /UNIQUE/);
});

test('reversal type and reverses_id must go together', () => {
  const db = createTestDb();
  const original = insertTransaction(db, 'transfer');
  assert.throws(() => insertTransaction(db, 'reversal', null), /CHECK constraint/);
  assert.throws(() => insertTransaction(db, 'transfer', original), /CHECK constraint/);
});

test('an idempotency key can be stored only once', () => {
  const db = createTestDb();
  const insert = db.prepare('INSERT INTO idempotency_keys (user_id, key, request_hash) VALUES (?, ?, ?)');
  insert.run(1, 'key-1', 'hash-a');
  assert.throws(() => insert.run(1, 'key-1', 'hash-b'), /UNIQUE|PRIMARY KEY/);
  insert.run(2, 'key-1', 'hash-a'); // another user may use the same key text
});
