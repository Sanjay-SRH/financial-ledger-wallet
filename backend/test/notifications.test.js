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

const send = (app, from, toAccountNumber, amount, key) =>
  app.request(
    'POST',
    '/transfers',
    { from_account_number: from.wallet.account_number, to_account_number: toAccountNumber, amount_minor: amount },
    { headers: headersFor(from.token, key) },
  );

const list = async (app, user, query = '') =>
  (await app.request('GET', `/notifications${query}`, undefined, { headers: headersFor(user.token) })).body;

async function threeUsers(app) {
  const alice = await makeAccount(app, { email: 'alice@example.com', funding: 1000 });
  const bob = await makeAccount(app, { email: 'bob@example.com' });
  const carol = await makeAccount(app, { email: 'carol@example.com' });
  return { alice, bob, carol };
}

test('notifications need a login', async () => {
  await withApp(async (app) => {
    for (const [method, path] of [
      ['GET', '/notifications'],
      ['POST', '/notifications/read-all'],
      ['POST', '/notifications/1/read'],
    ]) {
      assert.equal((await app.request(method, path)).status, 401, `${method} ${path}`);
    }
  });
});

test('a successful transfer notifies both the sender and the receiver, and nobody else (FR-10.1)', async () => {
  await withApp(async (app) => {
    const { alice, bob, carol } = await threeUsers(app);
    const res = await send(app, alice, bob.wallet.account_number, 300, 'k1');
    assert.equal(res.status, 201);

    const a = await list(app, alice);
    const b = await list(app, bob);
    assert.equal(a.notifications.length, 1);
    assert.equal(a.notifications[0].kind, 'TRANSFER_SENT');
    assert.equal(
      a.notifications[0].message,
      `You sent 300 minor units of INR to account ${bob.wallet.account_number} (transfer ${res.body.id}).`,
    );
    assert.equal(b.notifications.length, 1);
    assert.equal(b.notifications[0].kind, 'TRANSFER_RECEIVED');
    assert.equal(
      b.notifications[0].message,
      `You received 300 minor units of INR from account ${alice.wallet.account_number} (transfer ${res.body.id}).`,
    );
    assert.equal(a.notifications[0].read, false);
    assert.equal(a.unread_count, 1);
    assert.deepEqual((await list(app, carol)).notifications, []);
  });
});

test('sending the same request again does not notify again (FR-2.3)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    await send(app, alice, bob.wallet.account_number, 300, 'k1');
    const again = await send(app, alice, bob.wallet.account_number, 300, 'k1');
    assert.equal(again.status, 201);
    assert.equal((await list(app, alice)).notifications.length, 1);
    assert.equal((await list(app, bob)).notifications.length, 1);
  });
});

test('a refused transfer notifies only the user who started it (FR-10.2)', async () => {
  await withApp(async (app) => {
    // carol, the third user, starts the transfer, so a notification sent to the wrong user would show
    const { alice, bob, carol } = await threeUsers(app);
    const res = await send(app, carol, bob.wallet.account_number, 5000, 'k1');
    assert.equal(res.status, 422);
    const c = await list(app, carol);
    assert.equal(c.notifications.length, 1);
    assert.equal(c.notifications[0].kind, 'TRANSFER_FAILED');
    assert.equal(
      c.notifications[0].message,
      `Your transfer of 5000 minor units from account ${carol.wallet.account_number} to account ${bob.wallet.account_number} was refused: ${res.body.error.message}`,
    );
    assert.deepEqual((await list(app, bob)).notifications, []);
    assert.deepEqual((await list(app, alice)).notifications, []);
  });
});

test('every money refusal notifies the sender: no funds, same wallet, other currency, unknown receiver', async () => {
  await withApp(async (app) => {
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 1000 });
    const bob = await makeAccount(app, { email: 'bob@example.com' });
    const dave = await makeAccount(app, { email: 'dave@example.com', currency: 'USD' });
    const cases = [
      [bob.wallet.account_number, 5000, 422],
      [alice.wallet.account_number, 10, 422],
      [dave.wallet.account_number, 10, 422],
      ['000000000000', 10, 404],
    ];
    for (const [i, [to, amount, status]] of cases.entries()) {
      assert.equal((await send(app, alice, to, amount, `k${i}`)).status, status);
    }
    const a = await list(app, alice);
    assert.equal(a.notifications.length, 4);
    assert.ok(a.notifications.every((n) => n.kind === 'TRANSFER_FAILED'));
    assert.deepEqual((await list(app, bob)).notifications, []);
    assert.deepEqual((await list(app, dave)).notifications, []);
  });
});

test('requests that are not about the money notify nobody: bad input, someone else\'s wallet, no login', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    // not alice's wallet
    const forbidden = await app.request(
      'POST',
      '/transfers',
      { from_account_number: alice.wallet.account_number, to_account_number: bob.wallet.account_number, amount_minor: 10 },
      { headers: headersFor(bob.token, 'k1') },
    );
    assert.equal(forbidden.status, 403);
    // invalid amount
    const invalid = await app.request(
      'POST',
      '/transfers',
      { from_account_number: alice.wallet.account_number, to_account_number: bob.wallet.account_number, amount_minor: -5 },
      { headers: headersFor(alice.token, 'k2') },
    );
    assert.equal(invalid.status, 400);
    assert.equal((await app.request('POST', '/transfers', {}, { headers: { 'Idempotency-Key': 'k3' } })).status, 401);
    for (const user of [alice, bob]) assert.deepEqual((await list(app, user)).notifications, []);
  });
});

test('a transfer that rolls back leaves no notification for anyone (FR-10.1, NFR-5)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    app.db.exec(
      "CREATE TRIGGER break_credit BEFORE INSERT ON ledger_entries WHEN NEW.direction = 'CREDIT' AND NEW.wallet_id = " +
        bob.wallet.id +
        " BEGIN SELECT RAISE(ABORT, 'broken for this test'); END",
    );
    const originalError = console.error;
    console.error = () => {};
    try {
      assert.equal((await send(app, alice, bob.wallet.account_number, 300, 'k1')).status, 500);
    } finally {
      console.error = originalError;
    }
    assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM notifications').get().n, 0);
  });
});

test('if the notification itself cannot be written, the success transfer rolls back with it', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    app.db.exec("CREATE TRIGGER break_note BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'broken for this test'); END");
    const originalError = console.error;
    console.error = () => {};
    try {
      assert.equal((await send(app, alice, bob.wallet.account_number, 300, 'k1')).status, 500);
    } finally {
      console.error = originalError;
    }
    assert.equal(app.db.prepare('SELECT balance_minor FROM wallets WHERE id = ?').get(bob.wallet.id).balance_minor, 0);
    assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'transfer'").get().n, 0);
  });
});

test('a failed notification never changes the answer to a refused transfer (NFR-5)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    app.db.exec("CREATE TRIGGER break_note BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'broken for this test'); END");
    const res = await send(app, alice, bob.wallet.account_number, 5000, 'k1');
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'INSUFFICIENT_FUNDS');
  });
});

test('notifications are listed newest first, can be filtered to unread and are paged (FR-10)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    for (let i = 1; i <= 3; i++) await send(app, alice, bob.wallet.account_number, 10 * i, `k${i}`);
    const all = await list(app, alice);
    assert.deepEqual(all.notifications.map((n) => n.message.match(/You sent (\d+)/)[1]), ['30', '20', '10']);
    const page1 = await list(app, alice, '?limit=2');
    assert.equal(page1.notifications.length, 2);
    assert.equal(page1.next_before_id, page1.notifications[1].id);
    const page2 = await list(app, alice, `?limit=2&before_id=${page1.next_before_id}`);
    assert.equal(page2.notifications.length, 1);
    assert.equal(page2.next_before_id, null);

    await app.request('POST', `/notifications/${all.notifications[0].id}/read`, undefined, { headers: headersFor(alice.token) });
    const unread = await list(app, alice, '?unread=true');
    assert.equal(unread.notifications.length, 2);
    assert.equal(unread.unread_count, 2);
    for (const bad of ['?unread=yes', '?limit=0', '?before_id=x']) {
      const res = await app.request('GET', `/notifications${bad}`, undefined, { headers: headersFor(alice.token) });
      assert.equal(res.status, 400, bad);
    }
  });
});

test('a user can mark one notification as read, and doing it twice changes nothing', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    await send(app, alice, bob.wallet.account_number, 10, 'k1');
    const id = (await list(app, alice)).notifications[0].id;
    const first = await app.request('POST', `/notifications/${id}/read`, undefined, { headers: headersFor(alice.token) });
    assert.equal(first.status, 200);
    assert.equal(first.body.read, true);
    const readAt = app.db.prepare('SELECT read_at FROM notifications WHERE id = ?').get(id).read_at;
    assert.ok(readAt);
    const second = await app.request('POST', `/notifications/${id}/read`, undefined, { headers: headersFor(alice.token) });
    assert.equal(second.status, 200);
    assert.equal(app.db.prepare('SELECT read_at FROM notifications WHERE id = ?').get(id).read_at, readAt);
  });
});

test('nobody can read or mark another user\'s notification (NFR-10)', async () => {
  await withApp(async (app) => {
    const { alice, bob, carol } = await threeUsers(app);
    await send(app, alice, bob.wallet.account_number, 10, 'k1');
    const id = (await list(app, alice)).notifications[0].id;
    const res = await app.request('POST', `/notifications/${id}/read`, undefined, { headers: headersFor(carol.token) });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOTIFICATION_NOT_FOUND');
    assert.equal((await app.request('POST', '/notifications/99999/read', undefined, { headers: headersFor(alice.token) })).status, 404);
    assert.equal((await app.request('POST', '/notifications/abc/read', undefined, { headers: headersFor(alice.token) })).status, 400);
    assert.equal(app.db.prepare('SELECT read_at FROM notifications WHERE id = ?').get(id).read_at, null);
    assert.deepEqual((await list(app, carol)).notifications, []);
  });
});

test('read-all marks only the user\'s own notifications', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    await send(app, alice, bob.wallet.account_number, 10, 'k1');
    await send(app, alice, bob.wallet.account_number, 20, 'k2');
    const res = await app.request('POST', '/notifications/read-all', undefined, { headers: headersFor(alice.token) });
    assert.deepEqual(res.body, { marked_read: 2 });
    assert.equal((await list(app, alice)).unread_count, 0);
    assert.equal((await list(app, bob)).unread_count, 2);
    const again = await app.request('POST', '/notifications/read-all', undefined, { headers: headersFor(alice.token) });
    assert.deepEqual(again.body, { marked_read: 0 });
  });
});

test('the login approval request also shows up in the notification list (FR-7.2)', async () => {
  await withApp(async (app) => {
    const { alice } = await threeUsers(app);
    await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
    const pending = await app.request('POST', '/auth/login', { account_number: alice.wallet.account_number, password: TEST_PASSWORD });
    const n = (await list(app, alice)).notifications;
    assert.equal(n.length, 1);
    assert.equal(n[0].kind, 'LOGIN_REQUEST');
    assert.ok(n[0].message.includes(`request ${pending.body.login_request_id}`));
  });
});

test('no notification ever contains a password, a hash or a token (FR-10.3)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await threeUsers(app);
    await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
    const pending = await app.request('POST', '/auth/login', { account_number: alice.wallet.account_number, password: TEST_PASSWORD });
    await send(app, alice, bob.wallet.account_number, 100, 'k1');
    await send(app, alice, bob.wallet.account_number, 99999, 'k2');
    const hashes = app.db.prepare('SELECT password_hash FROM users WHERE password_hash IS NOT NULL').all().map((r) => r.password_hash);
    const everything = JSON.stringify(app.db.prepare('SELECT * FROM notifications').all());
    assert.ok(everything.length > 100);
    for (const secret of [TEST_PASSWORD, alice.token, bob.token, pending.body.poll_token, 'scrypt$', ...hashes]) {
      assert.ok(!everything.includes(secret), `notification text contains ${secret.slice(0, 12)}`);
    }
  });
});
