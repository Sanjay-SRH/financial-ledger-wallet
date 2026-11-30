import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/db/connection.js';
import { migrate } from '../src/db/migrate.js';
import { MIGRATIONS_DIR } from '../src/config.js';
import { insertUser } from '../test-support/helpers.js';
import { createWallet } from '../src/services/wallets.js';

// Concurrency tests for FR-3 (ADR-0002, TQ-4). An in-memory database belongs to one connection,
// so these use a temporary database FILE and several worker threads. Each worker opens its own
// connection; all of them are released at the same moment, so their transfers really overlap.
const workerFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'test-support', 'transfer-worker.js');

// Creates a temporary database file with two users: "a" and "b" (and more if asked).
function setup({ funding }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-concurrency-'));
  const dbPath = path.join(dir, 'ledger.db');
  const db = openDatabase(dbPath);
  migrate(db, MIGRATIONS_DIR);
  const a = createWallet(db, { userId: insertUser(db, 'a@example.com', 'A'), currency: 'INR', fundingMinor: funding });
  const b = createWallet(db, { userId: insertUser(db, 'b@example.com', 'B'), currency: 'INR', fundingMinor: funding });
  return { dir, dbPath, db, a, b };
}

// Starts one worker per job list, waits until all are ready, releases them together and
// returns the results of every worker.
async function runClients(dbPath, jobLists) {
  const signal = new SharedArrayBuffer(4);
  const flag = new Int32Array(signal);
  const workers = jobLists.map((jobs) => new Worker(workerFile, { workerData: { dbPath, signal, jobs } }));
  const done = workers.map(
    (worker) =>
      new Promise((resolve, reject) => {
        let ready = false;
        worker.on('message', (message) => {
          if (message === 'ready') ready = true;
          else resolve(message);
        });
        worker.on('error', reject);
        worker.on('exit', (code) => {
          if (code !== 0) reject(new Error(`worker stopped with code ${code}`));
        });
        worker.readyCheck = () => ready;
      }),
  );
  // Wait until every worker has opened its connection.
  for (let i = 0; i < 500 && !workers.every((w) => w.readyCheck()); i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(workers.every((w) => w.readyCheck()), 'all workers must be ready');
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
  return Promise.all(done);
}

function job(from, to, amount, key) {
  return { userId: from.user_id, idempotencyKey: key, fromAccountNumber: from.account_number, toAccountNumber: to.account_number, amountMinor: amount };
}

function balances(db) {
  return db.prepare('SELECT id, kind, balance_minor FROM wallets ORDER BY id').all();
}

// Every wallet equals its ledger, nothing user-owned is negative, and the total is zero.
function assertInvariants(db) {
  const rows = db
    .prepare(
      `SELECT w.id, w.kind, w.balance_minor,
              COALESCE(SUM(CASE le.direction WHEN 'CREDIT' THEN le.amount_minor ELSE -le.amount_minor END), 0) AS from_ledger
         FROM wallets w LEFT JOIN ledger_entries le ON le.wallet_id = w.id GROUP BY w.id`,
    )
    .all();
  for (const r of rows) {
    assert.equal(r.balance_minor, r.from_ledger, `wallet ${r.id} differs from its ledger`);
    if (r.kind === 'user') assert.ok(r.balance_minor >= 0, `wallet ${r.id} went negative`);
  }
  assert.equal(rows.reduce((sum, r) => sum + r.balance_minor, 0), 0, 'the total money changed');
}

test('10 simultaneous transfers of 300 from a wallet holding 1000: exactly 3 succeed (FR-3.3)', async () => {
  // Run it three times, because a race may not show on every run.
  for (let round = 0; round < 3; round += 1) {
    const { dir, dbPath, db, a, b } = setup({ funding: 1000 });
    try {
      const jobLists = Array.from({ length: 10 }, (_, i) => [job(a, b, 300, `key-${round}-${i}`)]);
      const results = (await runClients(dbPath, jobLists)).flat();

      assert.equal(results.filter((r) => r.ok).length, 3, JSON.stringify(results));
      const failed = results.filter((r) => !r.ok);
      assert.equal(failed.length, 7);
      assert.ok(failed.every((r) => r.code === 'INSUFFICIENT_FUNDS' && r.status === 422), JSON.stringify(failed));

      const [wa, wb] = balances(db).filter((w) => w.kind === 'user');
      assert.equal(wa.balance_minor, 100);
      assert.equal(wb.balance_minor, 1000 + 900);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'transfer'").get().n, 3);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM idempotency_keys').get().n, 3);
      assertInvariants(db);
    } finally {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('8 clients send the SAME key and body at the same time: exactly one transfer, all get its answer (FR-2.3)', async () => {
  const { dir, dbPath, db, a, b } = setup({ funding: 1000 });
  try {
    const jobLists = Array.from({ length: 8 }, () => [job(a, b, 400, 'key-double-submit')]);
    const results = (await runClients(dbPath, jobLists)).flat();

    assert.ok(results.every((r) => r.ok && r.status === 201), JSON.stringify(results));
    assert.equal(new Set(results.map((r) => r.id)).size, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'transfer'").get().n, 1);
    const [wa, wb] = balances(db).filter((w) => w.kind === 'user');
    assert.equal(wa.balance_minor, 600);
    assert.equal(wb.balance_minor, 1400);
    assertInvariants(db);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the same key with different amounts at the same time: one wins, the others get 409', async () => {
  const { dir, dbPath, db, a, b } = setup({ funding: 1000 });
  try {
    const jobLists = [100, 200, 300, 400].map((amount) => [job(a, b, amount, 'key-race')]);
    const results = (await runClients(dbPath, jobLists)).flat();

    assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results));
    const losers = results.filter((r) => !r.ok);
    assert.equal(losers.length, 3);
    assert.ok(losers.every((r) => r.status === 409 && r.code === 'IDEMPOTENCY_KEY_REUSED'), JSON.stringify(losers));
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'transfer'").get().n, 1);
    assertInvariants(db);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('transfers in both directions at the same time never lose or create money (NFR-4)', async () => {
  const { dir, dbPath, db, a, b } = setup({ funding: 500 });
  try {
    // 6 clients, each sends 15 small transfers, half of them from a to b and half from b to a.
    const jobLists = Array.from({ length: 6 }, (_, client) =>
      Array.from({ length: 15 }, (_, i) => (i % 2 === 0 ? job(a, b, 37 + client, `k-${client}-${i}`) : job(b, a, 41 + i, `k-${client}-${i}`))),
    );
    const results = (await runClients(dbPath, jobLists)).flat();

    assert.equal(results.length, 90);
    for (const r of results) assert.ok(r.ok || (r.status === 422 && r.code === 'INSUFFICIENT_FUNDS'), JSON.stringify(r));
    const accepted = results.filter((r) => r.ok).length;
    assert.ok(accepted > 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'transfer'").get().n, accepted);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM idempotency_keys').get().n, accepted);
    assertInvariants(db);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the database file uses WAL mode and a busy timeout (FR-3.4)', () => {
  const { dir, db } = setup({ funding: 100 });
  try {
    assert.equal(db.pragma('journal_mode', { simple: true }), 'wal');
    assert.equal(db.pragma('busy_timeout', { simple: true }), 5000);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
