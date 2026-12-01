import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { TEST_PASSWORD, headersFor, makeAccount } from '../test-support/accounts.js';

async function withApp(fn) {
  const app = await startApp();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

const as = (app, user, method, path, body) => app.request(method, path, body, { headers: headersFor(user.token) });

const total = (db) => db.prepare('SELECT COALESCE(SUM(balance_minor), 0) AS n FROM wallets').get().n;

test('the early user and wallet routes need a login (401) and the administrator role (403) (NFR-9, NFR-10)', async () => {
  await withApp(async (app) => {
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 100 });
    const routes = [
      ['POST', '/users', { name: 'X', email: 'x@example.com' }],
      ['GET', '/users'],
      ['GET', '/users/1'],
      ['GET', '/wallets'],
      ['GET', '/wallets/1'],
      ['GET', '/wallets/1/ledger'],
      ['POST', '/admin/wallets/1/fund', { amount_minor: 10 }],
    ];
    for (const [method, path, body] of routes) {
      assert.equal((await app.request(method, path, body)).status, 401, `${method} ${path} without login`);
      const res = await as(app, alice, method, path, body);
      assert.equal(res.status, 403, `${method} ${path} as a normal user`);
      assert.equal(res.body.error.code, 'FORBIDDEN');
    }
    assert.equal((await app.request('POST', '/wallets', { currency: 'USD' })).status, 401);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2, 'alice and the system user only');
  });
});

test('a user can open their own wallet in another currency, with a zero balance (FR-1.2)', async () => {
  await withApp(async (app) => {
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 100 });
    const res = await as(app, alice, 'POST', '/wallets', { currency: 'USD' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user_id, alice.userId);
    assert.equal(res.body.currency, 'USD');
    assert.equal(res.body.balance_minor, 0);
    assert.match(res.body.account_number, /^[1-9]\d{11}$/);
    // naming their own id is fine, a second wallet in the same currency is not (FR-1.5)
    assert.equal((await as(app, alice, 'POST', '/wallets', { currency: 'EUR', user_id: alice.userId })).status, 201);
    const again = await as(app, alice, 'POST', '/wallets', { currency: 'USD' });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'WALLET_EXISTS');
    const mine = await as(app, alice, 'GET', '/me/wallets');
    assert.deepEqual(mine.body.wallets.map((w) => w.currency), ['INR', 'USD', 'EUR']);
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'ADMIN_WALLET_CREATED'").get().n, 0);
  });
});

test('a user cannot create a wallet for someone else or fund a wallet, and nothing changes', async () => {
  await withApp(async (app) => {
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 100 });
    const bob = await makeAccount(app, { email: 'bob@example.com' });
    const before = app.db.prepare('SELECT COUNT(*) AS n FROM wallets').get().n;
    const other = await as(app, alice, 'POST', '/wallets', { user_id: bob.userId, currency: 'USD' });
    assert.equal(other.status, 403);
    const funded = await as(app, alice, 'POST', '/wallets', { currency: 'USD', initial_funding_minor: 1_000_000 });
    assert.equal(funded.status, 403);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM wallets').get().n, before);
    assert.equal(total(app.db), 0);
    const invalid = await as(app, alice, 'POST', '/wallets', { currency: 'usd' });
    assert.equal(invalid.status, 400);
  });
});

test('an administrator creates a funded wallet for any user, and it is audited (FR-1.4, FR-9.5)', async () => {
  await withApp(async (app) => {
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const bob = await makeAccount(app, { email: 'bob@example.com' });
    const res = await as(app, admin, 'POST', '/wallets', { user_id: bob.userId, currency: 'USD', initial_funding_minor: 5000 });
    assert.equal(res.status, 201);
    assert.equal(res.body.user_id, bob.userId);
    assert.equal(res.body.balance_minor, 5000);
    assert.equal(total(app.db), 0);
    const row = app.db.prepare("SELECT actor_user_id, subject, detail FROM audit_log WHERE event = 'ADMIN_WALLET_CREATED'").get();
    assert.deepEqual({ ...row }, {
      actor_user_id: admin.userId,
      subject: `wallet ${res.body.id}`,
      detail: `user ${bob.userId}, USD, funding 5000`,
    });
    assert.equal((await as(app, admin, 'POST', '/wallets', { user_id: 99999, currency: 'USD' })).status, 404);
  });
});

test('POST /users by an administrator is audited and the new user cannot log in without a password', async () => {
  await withApp(async (app) => {
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const created = await as(app, admin, 'POST', '/users', { name: 'Dave', email: 'dave@example.com' });
    assert.equal(created.status, 201);
    const row = app.db.prepare("SELECT actor_user_id, subject FROM audit_log WHERE event = 'ADMIN_USER_CREATED'").get();
    assert.deepEqual({ ...row }, { actor_user_id: admin.userId, subject: `user ${created.body.id}` });
    const wallet = await as(app, admin, 'POST', '/wallets', { user_id: created.body.id, currency: 'INR' });
    const login = await app.request('POST', '/auth/login', { account_number: wallet.body.account_number, password: TEST_PASSWORD });
    assert.equal(login.status, 401);
  });
});

test('an administrator funds an existing wallet through a balanced ledger transaction (FR-1.3, FR-1.4, FR-9.4)', async () => {
  await withApp(async (app) => {
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const bob = await makeAccount(app, { email: 'bob@example.com', funding: 100 });
    const res = await as(app, admin, 'POST', `/admin/wallets/${bob.wallet.id}/fund`, { amount_minor: 2500 });
    assert.equal(res.status, 201);
    assert.equal(res.body.wallet.id, bob.wallet.id);
    assert.equal(res.body.wallet.balance_minor, 2600);

    const tx = app.db.prepare('SELECT type FROM transactions WHERE id = ?').get(res.body.funding_transaction_id);
    assert.equal(tx.type, 'initial_funding');
    const entries = app.db
      .prepare('SELECT direction, amount_minor, wallet_id FROM ledger_entries WHERE transaction_id = ? ORDER BY direction')
      .all(res.body.funding_transaction_id);
    assert.deepEqual(entries.map((e) => ({ direction: e.direction, amount_minor: e.amount_minor })), [
      { direction: 'CREDIT', amount_minor: 2500 },
      { direction: 'DEBIT', amount_minor: 2500 },
    ]);
    assert.equal(entries.find((e) => e.direction === 'CREDIT').wallet_id, bob.wallet.id);
    const system = app.db.prepare("SELECT balance_minor FROM wallets WHERE kind = 'system' AND currency = 'INR'").get();
    assert.equal(system.balance_minor, -2600);
    assert.equal(total(app.db), 0);

    const audit = app.db.prepare("SELECT actor_user_id, subject, detail FROM audit_log WHERE event = 'ADMIN_WALLET_FUNDED'").get();
    assert.deepEqual({ ...audit }, {
      actor_user_id: admin.userId,
      subject: `wallet ${bob.wallet.id}`,
      detail: `2500 INR, transaction ${res.body.funding_transaction_id}`,
    });
    assert.equal((await as(app, admin, 'GET', '/admin/reconcile')).body.status, 'PASS');
    const history = await as(app, bob, 'GET', `/me/wallets/${bob.wallet.id}/history`);
    assert.equal(history.body.entries[0].type, 'initial_funding');
    assert.equal(history.body.entries[0].amount_minor, 2500);
  });
});

test('funding refuses unknown wallets, system wallets, bad amounts and a wallet that would overflow', async () => {
  await withApp(async (app) => {
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const bob = await makeAccount(app, { email: 'bob@example.com', funding: 100 });
    const systemId = app.db.prepare("SELECT id FROM wallets WHERE kind = 'system'").get().id;
    for (const id of [99999, systemId]) {
      const res = await as(app, admin, 'POST', `/admin/wallets/${id}/fund`, { amount_minor: 10 });
      assert.equal(res.status, 404, `wallet ${id}`);
      assert.equal(res.body.error.code, 'WALLET_NOT_FOUND');
    }
    assert.equal((await as(app, admin, 'POST', '/admin/wallets/abc/fund', { amount_minor: 10 })).status, 400);
    for (const body of [{}, { amount_minor: 0 }, { amount_minor: -5 }, { amount_minor: 1.5 }, { amount_minor: '10' }, { amount_minor: 1e13 }]) {
      const res = await as(app, admin, 'POST', `/admin/wallets/${bob.wallet.id}/fund`, body);
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    app.db.prepare('UPDATE wallets SET balance_minor = ? WHERE id = ?').run(Number.MAX_SAFE_INTEGER - 5, bob.wallet.id);
    const over = await as(app, admin, 'POST', `/admin/wallets/${bob.wallet.id}/fund`, { amount_minor: 10 });
    assert.equal(over.status, 422);
    assert.equal(over.body.error.code, 'LIMIT_EXCEEDED');
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'ADMIN_WALLET_FUNDED'").get().n, 0);
  });
});

test('the whole path works for a new person: register, get funded by an administrator, send money, see it', async () => {
  await withApp(async (app) => {
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const form = (n) => ({ name: `User ${n}`, email: `user${n}@example.com`, mobile: `98765432${10 + n}`, password: TEST_PASSWORD });
    const [one, two] = [
      (await app.request('POST', '/auth/register', form(1))).body,
      (await app.request('POST', '/auth/register', form(2))).body,
    ];
    const login = async (reg) =>
      (await app.request('POST', '/auth/login', { account_number: reg.wallet.account_number, password: TEST_PASSWORD })).body;
    const a = { token: (await login(one)).session_token };
    const funded = await as(app, admin, 'POST', `/admin/wallets/${one.wallet.id}/fund`, { amount_minor: 1000 });
    assert.equal(funded.status, 201);
    const sent = await app.request(
      'POST',
      '/transfers',
      { from_account_number: one.wallet.account_number, to_account_number: two.wallet.account_number, amount_minor: 400 },
      { headers: headersFor(a.token, 'key-1') },
    );
    assert.equal(sent.status, 201);
    const mine = await as(app, a, 'GET', '/me/wallets');
    assert.equal(mine.body.wallets[0].balance_minor, 600);
    assert.equal(mine.body.wallets[0].verified, true);
    assert.equal((await as(app, a, 'GET', '/notifications')).body.notifications[0].kind, 'TRANSFER_SENT');
    assert.equal((await as(app, admin, 'GET', '/admin/reconcile')).body.status, 'PASS');
  });
});
