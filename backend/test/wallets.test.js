import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { adminRequest } from '../test-support/accounts.js';
import { insertEntry, insertTransaction } from '../test-support/helpers.js';

async function withApp(fn) {
  const app = await startApp();
  // These routes are for administrators (NFR-9), so every request is sent as a logged-in administrator.
  const { request } = adminRequest(app);
  try {
    await fn({ ...app, request });
  } finally {
    await app.close();
  }
}

async function newUser(request, n = 1) {
  const res = await request('POST', '/users', { name: `User ${n}`, email: `user${n}@example.com` });
  return res.body.id;
}

// Total of all wallet balances, including system wallets. It must always be 0 (NFR-4).
function totalBalance(db) {
  return db.prepare('SELECT COALESCE(SUM(balance_minor), 0) AS total FROM wallets').get().total;
}

test('POST /wallets creates a wallet with an account number and a zero balance', () =>
  withApp(async ({ request, db }) => {
    const userId = await newUser(request);
    const res = await request('POST', '/wallets', { user_id: userId, currency: 'INR' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user_id, userId);
    assert.equal(res.body.currency, 'INR');
    assert.equal(res.body.balance_minor, 0);
    assert.match(res.body.account_number, /^[1-9]\d{11}$/);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger_entries').get().n, 0, 'no ledger entries without funding');
  }));

test('a user can have one wallet per currency', () =>
  withApp(async ({ request }) => {
    const userId = await newUser(request);
    assert.equal((await request('POST', '/wallets', { user_id: userId, currency: 'INR' })).status, 201);
    const again = await request('POST', '/wallets', { user_id: userId, currency: 'INR' });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'WALLET_EXISTS');
    assert.equal((await request('POST', '/wallets', { user_id: userId, currency: 'USD' })).status, 201);
  }));

test('POST /wallets for an unknown user returns 404', () =>
  withApp(async ({ request }) => {
    const res = await request('POST', '/wallets', { user_id: 999, currency: 'INR' });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'USER_NOT_FOUND');
  }));

test('POST /wallets rejects invalid input and stores nothing', () =>
  withApp(async ({ request, db }) => {
    const userId = await newUser(request);
    const bad = [
      {},
      { user_id: userId },
      { user_id: 'abc', currency: 'INR' },
      { user_id: 0, currency: 'INR' },
      { user_id: -1, currency: 'INR' },
      { user_id: 1.5, currency: 'INR' },
      { user_id: userId, currency: 'inr' },
      { user_id: userId, currency: 'IN' },
      { user_id: userId, currency: 'INRR' },
      { user_id: userId, currency: 5 },
      { user_id: userId, currency: 'INR', initial_funding_minor: 0 },
      { user_id: userId, currency: 'INR', initial_funding_minor: -100 },
      { user_id: userId, currency: 'INR', initial_funding_minor: 10.5 },
      { user_id: userId, currency: 'INR', initial_funding_minor: '100' },
      { user_id: userId, currency: 'INR', initial_funding_minor: null },
      { user_id: userId, currency: 'INR', initial_funding_minor: 1e13 },
    ];
    for (const body of bad) {
      const res = await request('POST', '/wallets', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallets').get().n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 0);
  }));

test('initial funding writes a balanced DEBIT and CREDIT and moves the balances', () =>
  withApp(async ({ request, db }) => {
    const userId = await newUser(request);
    const res = await request('POST', '/wallets', { user_id: userId, currency: 'INR', initial_funding_minor: 12_345 });
    assert.equal(res.status, 201);
    assert.equal(res.body.balance_minor, 12_345);

    const tx = db.prepare('SELECT id, type FROM transactions').all();
    assert.equal(tx.length, 1);
    assert.equal(tx[0].type, 'initial_funding');

    const entries = db.prepare('SELECT wallet_id, direction, amount_minor FROM ledger_entries ORDER BY id').all();
    assert.equal(entries.length, 2);
    const debit = entries.find((e) => e.direction === 'DEBIT');
    const credit = entries.find((e) => e.direction === 'CREDIT');
    assert.equal(debit.amount_minor, 12_345);
    assert.equal(credit.amount_minor, 12_345);
    assert.equal(credit.wallet_id, res.body.id);

    const system = db.prepare("SELECT id, balance_minor FROM wallets WHERE kind = 'system'").get();
    assert.equal(debit.wallet_id, system.id);
    assert.equal(system.balance_minor, -12_345);
    assert.equal(totalBalance(db), 0, 'total money in the system is unchanged');
  }));

test('stored balances always equal credits minus debits, and credits equal debits', () =>
  withApp(async ({ request, db }) => {
    for (let n = 1; n <= 5; n++) {
      const userId = await newUser(request, n);
      await request('POST', '/wallets', { user_id: userId, currency: n % 2 ? 'INR' : 'USD', initial_funding_minor: n * 1_000 + 7 });
    }
    const mismatches = db
      .prepare(
        `SELECT w.id FROM wallets w
         WHERE w.balance_minor != COALESCE((SELECT SUM(CASE direction WHEN 'CREDIT' THEN amount_minor ELSE -amount_minor END)
                                            FROM ledger_entries WHERE wallet_id = w.id), 0)`,
      )
      .all();
    assert.deepEqual(mismatches, []);
    const sums = db
      .prepare("SELECT SUM(CASE direction WHEN 'CREDIT' THEN amount_minor END) AS c, SUM(CASE direction WHEN 'DEBIT' THEN amount_minor END) AS d FROM ledger_entries")
      .get();
    assert.equal(sums.c, sums.d);
    assert.equal(totalBalance(db), 0);
  }));

test('one system wallet per currency is shared by all fundings', () =>
  withApp(async ({ request, db }) => {
    const a = await newUser(request, 1);
    const b = await newUser(request, 2);
    await request('POST', '/wallets', { user_id: a, currency: 'INR', initial_funding_minor: 100 });
    await request('POST', '/wallets', { user_id: b, currency: 'INR', initial_funding_minor: 250 });
    await request('POST', '/wallets', { user_id: a, currency: 'USD', initial_funding_minor: 300 });
    const systems = db.prepare("SELECT currency, balance_minor FROM wallets WHERE kind = 'system' ORDER BY currency").all();
    assert.deepEqual(systems, [
      { currency: 'INR', balance_minor: -350 },
      { currency: 'USD', balance_minor: -300 },
    ]);
  }));

test('a failed wallet creation leaves no funding behind', () =>
  withApp(async ({ request, db }) => {
    const userId = await newUser(request);
    await request('POST', '/wallets', { user_id: userId, currency: 'INR', initial_funding_minor: 100 });
    const before = db.prepare('SELECT COUNT(*) AS n FROM ledger_entries').get().n;
    const dup = await request('POST', '/wallets', { user_id: userId, currency: 'INR', initial_funding_minor: 999 });
    assert.equal(dup.status, 409);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger_entries').get().n, before);
    assert.equal(totalBalance(db), 0);
  }));

test('account numbers are unique and not a simple counter', () =>
  withApp(async ({ request }) => {
    const numbers = new Set();
    for (let n = 1; n <= 25; n++) {
      const userId = await newUser(request, n);
      const res = await request('POST', '/wallets', { user_id: userId, currency: 'INR' });
      numbers.add(res.body.account_number);
    }
    assert.equal(numbers.size, 25);
  }));

test('GET /wallets/:id returns the wallet; 404 if missing; 400 if malformed', () =>
  withApp(async ({ request }) => {
    const userId = await newUser(request);
    const created = await request('POST', '/wallets', { user_id: userId, currency: 'INR', initial_funding_minor: 50 });
    const found = await request('GET', `/wallets/${created.body.id}`);
    assert.equal(found.status, 200);
    assert.deepEqual(found.body, created.body);

    const missing = await request('GET', '/wallets/999');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'WALLET_NOT_FOUND');
    for (const bad of ['abc', '0', '-2', '2.5']) {
      assert.equal((await request('GET', `/wallets/${bad}`)).status, 400, bad);
    }
  }));

test('GET /wallets lists user wallets, filters by user_id and hides system wallets', () =>
  withApp(async ({ request, db }) => {
    const a = await newUser(request, 1);
    const b = await newUser(request, 2);
    await request('POST', '/wallets', { user_id: a, currency: 'INR', initial_funding_minor: 100 });
    await request('POST', '/wallets', { user_id: a, currency: 'USD' });
    await request('POST', '/wallets', { user_id: b, currency: 'INR' });

    const all = await request('GET', '/wallets');
    assert.equal(all.body.wallets.length, 3);
    assert.ok(all.body.wallets.every((w) => w.account_number.startsWith('SYS-') === false));

    const onlyA = await request('GET', `/wallets?user_id=${a}`);
    assert.deepEqual(onlyA.body.wallets.map((w) => w.currency), ['INR', 'USD']);
    assert.equal((await request('GET', '/wallets?user_id=abc')).status, 400);

    const system = db.prepare("SELECT id FROM wallets WHERE kind = 'system'").get();
    assert.equal((await request('GET', `/wallets/${system.id}`)).status, 404);
    assert.equal((await request('GET', `/wallets/${system.id}/ledger`)).status, 404);
  }));

test('GET /wallets/:id/ledger shows entries newest first', () =>
  withApp(async ({ request }) => {
    const userId = await newUser(request);
    const wallet = await request('POST', '/wallets', { user_id: userId, currency: 'INR', initial_funding_minor: 700 });
    const res = await request('GET', `/wallets/${wallet.body.id}/ledger`);
    assert.equal(res.status, 200);
    assert.equal(res.body.entries.length, 1);
    const [entry] = res.body.entries;
    assert.equal(entry.direction, 'CREDIT');
    assert.equal(entry.amount_minor, 700);
    assert.equal(entry.transaction_type, 'initial_funding');
    assert.equal(typeof entry.transaction_id, 'number');
    assert.equal(res.body.next_before_id, null);
  }));

test('ledger pagination uses a cursor and validates its parameters', () =>
  withApp(async ({ request, db }) => {
    const userId = await newUser(request);
    const wallet = await request('POST', '/wallets', { user_id: userId, currency: 'INR' });
    const walletId = wallet.body.id;

    // Seven entries on this wallet, inserted directly.
    const ids = [];
    for (let n = 1; n <= 7; n++) {
      const transactionId = insertTransaction(db, 'initial_funding');
      ids.push(insertEntry(db, { transactionId, walletId, direction: 'CREDIT', amount: n }));
    }

    const first = await request('GET', `/wallets/${walletId}/ledger?limit=3`);
    assert.deepEqual(first.body.entries.map((e) => e.id), [ids[6], ids[5], ids[4]]);
    assert.equal(first.body.next_before_id, ids[4]);

    const second = await request('GET', `/wallets/${walletId}/ledger?limit=3&before_id=${first.body.next_before_id}`);
    assert.deepEqual(second.body.entries.map((e) => e.id), [ids[3], ids[2], ids[1]]);

    const last = await request('GET', `/wallets/${walletId}/ledger?limit=3&before_id=${second.body.next_before_id}`);
    assert.deepEqual(last.body.entries.map((e) => e.id), [ids[0]]);
    assert.equal(last.body.next_before_id, null);

    const exact = await request('GET', `/wallets/${walletId}/ledger?limit=7`);
    assert.equal(exact.body.entries.length, 7);
    assert.equal(exact.body.next_before_id, null, 'no next page when everything fits');

    for (const query of ['limit=0', 'limit=201', 'limit=abc', 'before_id=abc', 'before_id=0']) {
      assert.equal((await request('GET', `/wallets/${walletId}/ledger?${query}`)).status, 400, query);
    }
  }));

test('only entries of the requested wallet are listed', () =>
  withApp(async ({ request }) => {
    const a = await newUser(request, 1);
    const b = await newUser(request, 2);
    const walletA = await request('POST', '/wallets', { user_id: a, currency: 'INR', initial_funding_minor: 111 });
    const walletB = await request('POST', '/wallets', { user_id: b, currency: 'INR', initial_funding_minor: 222 });
    const ledgerA = await request('GET', `/wallets/${walletA.body.id}/ledger`);
    const ledgerB = await request('GET', `/wallets/${walletB.body.id}/ledger`);
    assert.deepEqual(ledgerA.body.entries.map((e) => e.amount_minor), [111]);
    assert.deepEqual(ledgerB.body.entries.map((e) => e.amount_minor), [222]);
  }));

test('SQL injection text in input is treated as plain data', () =>
  withApp(async ({ request, db }) => {
    const res = await request('POST', '/users', { name: "Robert'); DROP TABLE users;--", email: 'bobby@example.com' });
    assert.equal(res.status, 201);
    assert.equal(res.body.name, "Robert'); DROP TABLE users;--");
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2, 'the new user and the test administrator');
  }));
