import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { insertUser, insertWallet } from '../test-support/helpers.js';
import {
  login,
  setPassword,
  MAX_FAILED_LOGINS,
  MAX_FAILED_LOGINS_PER_IP,
  MAX_FAILED_LOGINS_PER_ACCOUNT,
} from '../src/services/auth.js';

// Regression tests for the problems found in review of the first release.

const PASSWORD = 'correct horse battery';
const WRONG = 'wrong horse stapler';

async function withApp(fn) {
  const app = await startApp();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

async function makeUser(db, { email = 'alice@example.com', account = '111111111111', mobile = '9876543210' } = {}) {
  const userId = insertUser(db, email, 'Alice');
  insertWallet(db, { userId, accountNumber: account });
  await setPassword(db, userId, PASSWORD);
  db.prepare('UPDATE users SET mobile = ? WHERE id = ?').run(mobile, userId);
  return userId;
}

const tryLogin = (db, password, ip, account = '111111111111') =>
  login(db, { accountNumber: account, password, ip }).then(
    () => 200,
    (err) => err.status,
  );

// ---- 1. the login limit holds when requests arrive at the same time ----

test('25 wrong passwords sent at the same time are limited like 25 sent one by one', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        app.request('POST', '/auth/login', { account_number: '111111111111', password: WRONG }).then((r) => r.status),
      ),
    );
    assert.equal(results.filter((s) => s === 401).length, MAX_FAILED_LOGINS);
    assert.equal(results.filter((s) => s === 429).length, 25 - MAX_FAILED_LOGINS);
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'LOGIN_FAILED'").get().n, MAX_FAILED_LOGINS);
  });
});

// ---- 2. a stranger cannot lock the owner out ----

test('failed logins from another address do not lock the owner out', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    for (let i = 0; i < MAX_FAILED_LOGINS; i += 1) assert.equal(await tryLogin(app.db, WRONG, '10.0.0.66'), 401);
    assert.equal(await tryLogin(app.db, WRONG, '10.0.0.66'), 429); // the stranger is blocked
    assert.equal(await tryLogin(app.db, PASSWORD, '10.0.0.1'), 200); // the owner gets in
  });
});

test('the same address is still blocked after 5 failures, even with the right password', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    for (let i = 0; i < MAX_FAILED_LOGINS; i += 1) await tryLogin(app.db, WRONG, '10.0.0.1');
    assert.equal(await tryLogin(app.db, PASSWORD, '10.0.0.1'), 429);
  });
});

test('one address cannot try many account numbers without limit', async () => {
  await withApp(async (app) => {
    for (let i = 0; i < MAX_FAILED_LOGINS_PER_IP; i += 1) {
      assert.equal(await tryLogin(app.db, WRONG, '10.0.0.66', `9000000000${String(i).padStart(2, '0')}`), 401);
    }
    assert.equal(await tryLogin(app.db, WRONG, '10.0.0.66', '900000000099'), 429);
  });
});

test('many addresses together cannot guess one account without limit', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    for (let i = 0; i < MAX_FAILED_LOGINS_PER_ACCOUNT; i += 1) await tryLogin(app.db, WRONG, `10.1.${Math.floor(i / 200)}.${i % 200}`);
    assert.equal(await tryLogin(app.db, PASSWORD, '10.9.9.9'), 429);
  });
});

test('a successful login does not use up the attempts', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    for (let i = 0; i < MAX_FAILED_LOGINS * 3; i += 1) assert.equal(await tryLogin(app.db, PASSWORD, '10.0.0.1'), 200);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM login_attempts').get().n, 0);
  });
});

// ---- 3. idempotency keys are private to each user ----
// (the two-user cases are in transfers.test.js, "another user who reuses a key ...")

test('the key table is unique per user and key', async () => {
  await withApp(async (app) => {
    const cols = app.db.prepare('PRAGMA table_info(idempotency_keys)').all().filter((c) => c.pk > 0).map((c) => c.name);
    assert.deepEqual(cols.sort(), ['key', 'user_id']);
  });
});

// ---- 4. one phone number, one account, however it is written ----

test('the same mobile number cannot be registered under another spelling (FR-6.3)', async () => {
  await withApp(async (app) => {
    const form = (email, mobile) => ({ name: 'Bob', email, mobile, password: PASSWORD });
    const first = await app.request('POST', '/auth/register', form('a@example.com', '+919876543210'));
    assert.equal(first.status, 201);
    assert.equal(first.body.user.mobile, '9876543210');
    for (const [i, spelling] of ['9876543210', '919876543210', '+91 98765 43210', '98765-43210', '+91-9876543210'].entries()) {
      const again = await app.request('POST', '/auth/register', form(`b${i}@example.com`, spelling));
      assert.equal(again.status, 409, spelling);
      assert.equal(again.body.error.code, 'MOBILE_TAKEN');
    }
  });
});

test('a mobile number stored in the old form with a + is still found as taken', async () => {
  await withApp(async (app) => {
    await makeUser(app.db, { mobile: '+919876543210' });
    const res = await app.request('POST', '/auth/register', { name: 'Bob', email: 'bob@example.com', mobile: '9876543210', password: PASSWORD });
    assert.equal(res.status, 409);
  });
});

// ---- 5. a broken address is the client's mistake, not a server error ----

test('a malformed % sequence in the address gives 400, not 500', async () => {
  await withApp(async (app) => {
    const errors = [];
    const original = console.error;
    console.error = (...args) => errors.push(args);
    try {
      const res = await app.request('GET', '/transfers/%E0%A4%A');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'BAD_REQUEST');
    } finally {
      console.error = original;
    }
    assert.deepEqual(errors, []); // nothing was dumped to the console
  });
});
