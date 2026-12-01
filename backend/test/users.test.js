import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { adminRequest } from '../test-support/accounts.js';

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

test('POST /users creates a user and returns it', () =>
  withApp(async ({ request }) => {
    const res = await request('POST', '/users', { name: '  Alice  ', email: 'Alice@Example.com' });
    assert.equal(res.status, 201);
    assert.equal(res.body.name, 'Alice');
    assert.equal(res.body.email, 'alice@example.com');
    assert.equal(typeof res.body.id, 'number');
    assert.deepEqual(Object.keys(res.body).sort(), ['created_at', 'email', 'id', 'name']);
  }));

test('POST /users rejects a duplicate email, ignoring capital letters', () =>
  withApp(async ({ request }) => {
    await request('POST', '/users', { name: 'Alice', email: 'alice@example.com' });
    const res = await request('POST', '/users', { name: 'Other', email: 'ALICE@example.com' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_TAKEN');
  }));

test('POST /users rejects invalid input with VALIDATION_ERROR', () =>
  withApp(async ({ request, db }) => {
    const bad = [
      {},
      { name: 'Alice' },
      { email: 'alice@example.com' },
      { name: '', email: 'alice@example.com' },
      { name: 'x'.repeat(101), email: 'alice@example.com' },
      { name: 'Alice', email: 'not-an-email' },
      { name: 5, email: 'alice@example.com' },
      { name: 'Alice', email: ['alice@example.com'] },
    ];
    for (const body of bad) {
      const res = await request('POST', '/users', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1, 'nothing is stored (only the test administrator exists)');
  }));

test('POST /users rejects a body that is not a JSON object', () =>
  withApp(async ({ request }) => {
    for (const rawBody of ['[]', '"text"', '5', 'null']) {
      const res = await request('POST', '/users', undefined, { rawBody });
      assert.equal(res.status, 400, rawBody);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
    const broken = await request('POST', '/users', undefined, { rawBody: '{oops' });
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error.code, 'INVALID_JSON');
    const empty = await request('POST', '/users');
    assert.equal(empty.status, 400);
  }));

test('the system email cannot be registered', () =>
  withApp(async ({ request }) => {
    const res = await request('POST', '/users', { name: 'Sneaky', email: 'system@ledger.internal' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_TAKEN');
  }));

test('GET /users lists users in order and hides the system user', () =>
  withApp(async ({ request }) => {
    const alice = await request('POST', '/users', { name: 'Alice', email: 'alice@example.com' });
    await request('POST', '/users', { name: 'Bob', email: 'bob@example.com' });
    // Funding creates the hidden system user.
    await request('POST', '/wallets', { user_id: alice.body.id, currency: 'INR', initial_funding_minor: 500 });

    const res = await request('GET', '/users');
    assert.equal(res.status, 200);
    // The first user is the test administrator that sends the requests.
    assert.deepEqual(res.body.users.map((u) => u.email), ['test-admin@example.com', 'alice@example.com', 'bob@example.com']);

    const limited = await request('GET', '/users?limit=1');
    assert.equal(limited.body.users.length, 1);
    assert.equal((await request('GET', '/users?limit=0')).status, 400);
    assert.equal((await request('GET', '/users?limit=501')).status, 400);
  }));

test('GET /users/:id returns one user, 404 if missing, 400 if malformed', () =>
  withApp(async ({ request }) => {
    const created = await request('POST', '/users', { name: 'Alice', email: 'alice@example.com' });
    const found = await request('GET', `/users/${created.body.id}`);
    assert.equal(found.status, 200);
    assert.deepEqual(found.body, created.body);

    const missing = await request('GET', '/users/999');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'USER_NOT_FOUND');

    for (const bad of ['abc', '0', '-1', '1.5', '01']) {
      const res = await request('GET', `/users/${bad}`);
      assert.equal(res.status, 400, bad);
    }
  }));

test('the hidden system user cannot be read by id', () =>
  withApp(async ({ request, db }) => {
    await request('POST', '/users', { name: 'Alice', email: 'alice@example.com' });
    await request('POST', '/wallets', { user_id: 1, currency: 'INR', initial_funding_minor: 500 });
    const system = db.prepare("SELECT id FROM users WHERE email = 'system@ledger.internal'").get();
    assert.ok(system, 'the system user exists');
    assert.equal((await request('GET', `/users/${system.id}`)).status, 404);
  }));
