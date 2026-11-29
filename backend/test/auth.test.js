import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { insertUser, insertWallet } from '../test-support/helpers.js';
import { setPassword } from '../src/services/auth.js';
import { requireAdmin, requireUser } from '../src/http/auth.js';

const PASSWORD = 'correct horse battery';
const WRONG_PASSWORD = 'wrong horse stapler';

async function withApp(fn) {
  const app = await startApp();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

// A user with a password and one wallet. The account number is what the user logs in with.
async function makeUser(db, { email = 'alice@example.com', account = '111111111111', role = 'user', twoFactor = false } = {}) {
  const userId = insertUser(db, email, 'Alice');
  insertWallet(db, { userId, accountNumber: account });
  await setPassword(db, userId, PASSWORD);
  db.prepare('UPDATE users SET role = ?, two_factor_enabled = ? WHERE id = ?').run(role, twoFactor ? 1 : 0, userId);
  return userId;
}

function auth(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

// request() has no header support in the shared helper, so protected calls use fetch directly.
async function call(app, method, path, token, body) {
  const res = await fetch(`${app.url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? auth(token).headers : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function loginOk(app, account = '111111111111') {
  const res = await app.request('POST', '/auth/login', { account_number: account, password: PASSWORD });
  assert.equal(res.status, 200);
  return res.body.session_token;
}

test('login with the right account number and password returns a session', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const res = await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD });
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.session_token, 'string');
    assert.ok(res.body.session_token.length >= 40);
    assert.equal(res.body.user.email, 'alice@example.com');
    assert.equal(res.body.user.role, 'user');
    assert.deepEqual(Object.keys(res.body.user).sort(), ['email', 'id', 'name', 'role', 'two_factor_enabled']);
    const me = await call(app, 'GET', '/auth/me', res.body.session_token);
    assert.equal(me.status, 200);
    assert.equal(me.body.email, 'alice@example.com');
  });
});

test('the session token is stored only as a hash', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const token = await loginOk(app);
    const rows = app.db.prepare('SELECT token_hash FROM sessions').all();
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].token_hash, token);
    assert.ok(!JSON.stringify(rows).includes(token));
  });
});

test('wrong password and unknown account give the same answer', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const wrong = await app.request('POST', '/auth/login', { account_number: '111111111111', password: WRONG_PASSWORD });
    const unknown = await app.request('POST', '/auth/login', { account_number: '999999999999', password: PASSWORD });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
    assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');
  });
});

test('a user without a password cannot log in', async () => {
  await withApp(async (app) => {
    const userId = insertUser(app.db);
    insertWallet(app.db, { userId, accountNumber: '222222222222' });
    const res = await app.request('POST', '/auth/login', { account_number: '222222222222', password: WRONG_PASSWORD });
    assert.equal(res.status, 401);
  });
});

test('system wallets cannot be used to log in', async () => {
  await withApp(async (app) => {
    const userId = insertUser(app.db, 'system2@example.com', 'Sys');
    insertWallet(app.db, { userId, accountNumber: 'SYS-INR', kind: 'system' });
    await setPassword(app.db, userId, PASSWORD);
    const res = await app.request('POST', '/auth/login', { account_number: 'SYS-INR', password: PASSWORD });
    assert.equal(res.status, 401);
  });
});

test('login rejects invalid input with VALIDATION_ERROR', async () => {
  await withApp(async (app) => {
    for (const body of [{}, { account_number: '1' }, { password: 'x' }, { account_number: 5, password: 'x' }, { account_number: '1', password: '' }, { account_number: '1', password: 'x'.repeat(129) }]) {
      const res = await app.request('POST', '/auth/login', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
  });
});

test('failed logins are written to the audit log without the password', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    await app.request('POST', '/auth/login', { account_number: '111111111111', password: WRONG_PASSWORD });
    const rows = app.db.prepare('SELECT * FROM audit_log').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].event, 'LOGIN_FAILED');
    assert.equal(rows[0].subject, '111111111111');
    assert.ok(!JSON.stringify(rows).includes(WRONG_PASSWORD));
  });
});

test('after 5 failed logins the account number is blocked with 429, even with the right password', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    for (let i = 0; i < 5; i += 1) {
      const res = await app.request('POST', '/auth/login', { account_number: '111111111111', password: WRONG_PASSWORD });
      assert.equal(res.status, 401);
    }
    const blocked = await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'TOO_MANY_ATTEMPTS');
    // Another account is not affected.
    await makeUser(app.db, { email: 'bob@example.com', account: '333333333333' });
    const other = await app.request('POST', '/auth/login', { account_number: '333333333333', password: PASSWORD });
    assert.equal(other.status, 200);
  });
});

test('protected routes need a valid session', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    assert.equal((await call(app, 'GET', '/auth/me')).status, 401);
    assert.equal((await call(app, 'GET', '/auth/me', 'not-a-real-token')).status, 401);
    const token = await loginOk(app);
    assert.equal((await call(app, 'GET', '/auth/me', token)).status, 200);
  });
});

test('an expired session is rejected', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const token = await loginOk(app);
    app.db.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    assert.equal((await call(app, 'GET', '/auth/me', token)).status, 401);
  });
});

test('logout ends the session on the server', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const token = await loginOk(app);
    assert.equal((await call(app, 'POST', '/auth/logout', token)).status, 200);
    assert.equal((await call(app, 'GET', '/auth/me', token)).status, 401);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);
  });
});

test('requireAdmin gives 401 without a session, 403 for a user and passes an administrator', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    await makeUser(app.db, { email: 'root@example.com', account: '444444444444', role: 'admin' });
    const userToken = await loginOk(app, '111111111111');
    const adminToken = await loginOk(app, '444444444444');
    const headers = (token) => ({ authorization: `Bearer ${token}` });

    assert.throws(() => requireAdmin(app.db, {}), (e) => e.status === 401);
    assert.throws(() => requireAdmin(app.db, headers(userToken)), (e) => e.status === 403 && e.code === 'FORBIDDEN');
    assert.equal(requireAdmin(app.db, headers(adminToken)).role, 'admin');
    assert.equal(requireUser(app.db, headers(userToken)).role, 'user');
  });
});

test('the role cannot be anything but user or admin', async () => {
  await withApp(async ({ db }) => {
    const userId = insertUser(db);
    assert.throws(() => db.prepare("UPDATE users SET role = 'superuser' WHERE id = ?").run(userId), /CHECK/);
  });
});

test('with 2FA on, a correct password creates a PENDING request and no session (FR-7.1)', async () => {
  await withApp(async (app) => {
    const userId = await makeUser(app.db, { twoFactor: true });
    const res = await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD });
    assert.equal(res.status, 202);
    assert.equal(res.body.status, 'PENDING');
    assert.equal(typeof res.body.poll_token, 'string');
    assert.equal(res.body.session_token, undefined);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);

    const request = app.db.prepare('SELECT * FROM login_requests').get();
    assert.equal(request.status, 'PENDING');
    assert.equal(request.user_id, userId);
    assert.notEqual(request.poll_token_hash, res.body.poll_token);
  });
});

test('the login request sends an in-app notification that holds no secret (FR-7.2, FR-10.3)', async () => {
  await withApp(async (app) => {
    await makeUser(app.db, { twoFactor: true });
    const res = await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD });
    const notes = app.db.prepare('SELECT * FROM notifications').all();
    assert.equal(notes.length, 1);
    assert.equal(notes[0].kind, 'LOGIN_REQUEST');
    for (const secret of [PASSWORD, res.body.poll_token, 'scrypt$']) {
      assert.ok(!notes[0].message.includes(secret));
    }
  });
});

// Starts a 2FA login and returns what the browser got, plus a session of the same user
// (the "other device" that approves).
async function pendingLogin(app) {
  await makeUser(app.db);
  const approverToken = await loginOk(app); // 2FA is still off here
  app.db.prepare('UPDATE users SET two_factor_enabled = 1').run();
  const res = await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD });
  assert.equal(res.status, 202);
  return { approverToken, id: res.body.login_request_id, pollToken: res.body.poll_token };
}

test('approval starts a session, handed out once to the browser that logged in (FR-7.2)', async () => {
  await withApp(async (app) => {
    const { approverToken, id, pollToken } = await pendingLogin(app);

    const before = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
    assert.deepEqual(before.body, { status: 'PENDING' });

    const approved = await call(app, 'POST', `/auth/login-requests/${id}/approve`, approverToken);
    assert.equal(approved.status, 200);
    assert.deepEqual(approved.body, { id, status: 'APPROVED' });

    const first = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
    assert.equal(first.body.status, 'APPROVED');
    assert.equal(typeof first.body.session_token, 'string');
    assert.equal((await call(app, 'GET', '/auth/me', first.body.session_token)).status, 200);

    const second = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
    assert.equal(second.body.status, 'APPROVED');
    assert.equal(second.body.session_token, undefined);
  });
});

test('a pending request never produces a session', async () => {
  await withApp(async (app) => {
    const { id, pollToken } = await pendingLogin(app);
    for (let i = 0; i < 3; i += 1) {
      const res = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
      assert.equal(res.body.session_token, undefined);
    }
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 1); // only the approver's
  });
});

test('a wrong poll token cannot collect the session', async () => {
  await withApp(async (app) => {
    const { approverToken, id } = await pendingLogin(app);
    await call(app, 'POST', `/auth/login-requests/${id}/approve`, approverToken);
    const res = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: 'wrong-token' });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'LOGIN_REQUEST_NOT_FOUND');
  });
});

test('denial rejects the login and is audited (FR-7.2, FR-7.4)', async () => {
  await withApp(async (app) => {
    const { approverToken, id, pollToken } = await pendingLogin(app);
    const denied = await call(app, 'POST', `/auth/login-requests/${id}/deny`, approverToken);
    assert.deepEqual(denied.body, { id, status: 'DENIED' });
    const poll = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
    assert.deepEqual(poll.body, { status: 'DENIED' });
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'LOGIN_DENIED'").get().n, 1);
    // A decided request cannot be decided again.
    const again = await call(app, 'POST', `/auth/login-requests/${id}/approve`, approverToken);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'LOGIN_REQUEST_CLOSED');
  });
});

test('an unanswered request expires after 2 minutes and is audited (FR-7.3, FR-7.4)', async () => {
  await withApp(async (app) => {
    const { approverToken, id, pollToken } = await pendingLogin(app);
    const row = app.db.prepare('SELECT created_at, expires_at FROM login_requests WHERE id = ?').get(id);
    assert.equal(new Date(row.expires_at) - new Date(row.created_at), 120_000);

    app.db.prepare("UPDATE login_requests SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(id);
    const poll = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
    assert.deepEqual(poll.body, { status: 'EXPIRED' });
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'LOGIN_EXPIRED'").get().n, 1);

    const late = await call(app, 'POST', `/auth/login-requests/${id}/approve`, approverToken);
    assert.equal(late.status, 409);
    const again = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pollToken });
    assert.equal(again.body.session_token, undefined);
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'LOGIN_EXPIRED'").get().n, 1);
  });
});

test('a user can decide only their own login requests', async () => {
  await withApp(async (app) => {
    const { id } = await pendingLogin(app);
    await makeUser(app.db, { email: 'bob@example.com', account: '555555555555' });
    const bobToken = await loginOk(app, '555555555555');
    const res = await call(app, 'POST', `/auth/login-requests/${id}/approve`, bobToken);
    assert.equal(res.status, 404);
    assert.equal(app.db.prepare('SELECT status FROM login_requests WHERE id = ?').get(id).status, 'PENDING');
    const list = await call(app, 'GET', '/auth/login-requests', bobToken);
    assert.deepEqual(list.body, { login_requests: [] });
  });
});

test('GET /auth/login-requests lists the pending requests of the logged-in user', async () => {
  await withApp(async (app) => {
    const { approverToken, id } = await pendingLogin(app);
    const list = await call(app, 'GET', '/auth/login-requests', approverToken);
    assert.equal(list.status, 200);
    assert.equal(list.body.login_requests.length, 1);
    assert.equal(list.body.login_requests[0].id, id);
    assert.equal((await call(app, 'GET', '/auth/login-requests')).status, 401);
  });
});

test('POST /auth/two-factor turns 2FA on and off for the logged-in user', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const token = await loginOk(app);
    const on = await call(app, 'POST', '/auth/two-factor', token, { enabled: true });
    assert.deepEqual(on.body, { two_factor_enabled: true });
    assert.equal((await call(app, 'GET', '/auth/me', token)).body.two_factor_enabled, true);
    const login = await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD });
    assert.equal(login.status, 202);
    const bad = await call(app, 'POST', '/auth/two-factor', token, { enabled: 'yes' });
    assert.equal(bad.status, 400);
    await call(app, 'POST', '/auth/two-factor', token, { enabled: false });
    assert.equal((await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD })).status, 200);
    assert.equal((await call(app, 'POST', '/auth/two-factor', undefined, { enabled: true })).status, 401);
  });
});

test('the audit log cannot be changed or deleted', async () => {
  await withApp(async ({ db }) => {
    db.prepare("INSERT INTO audit_log (event) VALUES ('TEST')").run();
    assert.throws(() => db.prepare("UPDATE audit_log SET event = 'X'").run(), /append-only/);
    assert.throws(() => db.prepare('DELETE FROM audit_log').run(), /append-only/);
  });
});

test('no API response ever contains a password hash', async () => {
  await withApp(async (app) => {
    await makeUser(app.db);
    const token = await loginOk(app);
    const bodies = [
      await call(app, 'GET', '/auth/me', token),
      await app.request('GET', '/users'),
      await app.request('GET', '/users/1'),
      await app.request('POST', '/auth/login', { account_number: '111111111111', password: PASSWORD }),
    ];
    for (const res of bodies) assert.ok(!JSON.stringify(res.body).includes('scrypt$'));
  });
});
