import {test} from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { TEST_PASSWORD, headersFor, makeAccount } from '../test-support/accounts.js';

async function withApp(fn){
    const app = await startApp();
    try{ await fn(app); }
    finally{ await app.close(); }
}

async function world(app){
    const admin = await makeAccount(app, {email: 'admin@example.com', role: 'admin'});
    const alice = await makeAccount(app, {email: 'alice@example.com', funding: 1000});
    const bob = await makeAccount(app, {email: 'bob@example.com', funding: 200, currency: 'USD'});
    const carol = await makeAccount(app, {email: 'carol@example.com'});

    const res = await app.request(
        'POST', '/transfers',
        { from_account_number: alice.wallet.account_number, to_account_number: carol.wallet.account_number, amount_minor: 250},
        { headers: headersFor(alice.token, 'k1')}
    );
    return {admin, alice, bob, carol, transferId: res.body.id};
}

const asAdmin = (app, admin, method, path, body) =>
    app.request(method, path, body, {headers: headersFor(admin.token)});

const ADMIN_ROUTES = [
    ['GET', '/admin/users'],
    ['GET', '/admin/wallets'],
    ['GET', '/admin/transactions'],
    ['GET', '/admin/audit-log'],
    ['GET', '/admin/login-requests'],
    ['GET', '/admin/reconcile'],
    ['POST', '/admin/login-requests/1/approve'],
    ['POST', '/admin/login-requests/1/deny'],
    ['POST', '/admin/users/1/disable-two-factor'],
    ['POST', '/transfers/1/reverse']
];


test('every admin route needs a login (401) and the administrator role (403) (NFR-9)', async () => {
    await withApp(async (app) => {
        const { alice } = await world(app);
        for (const [method, path] of ADMIN_ROUTES) {
            const anonymous = await app.request(method, path);
            assert.equal(anonymous.status, 401, `${method} ${path} without login`);
            const user = await app.request(method, path, undefined, { headers: headersFor(alice.token) });
            assert.equal(user.status, 403, `${method} ${path} as a normal user`);
            assert.equal(user.body.error.code, 'FORBIDDEN');
        }
    });
});

test('GET /admin/users lists every user without secrets and hides the system user (FR-9.1)', async () => {
    await withApp(async (app) => {
        const { admin } = await world(app);
        const res = await asAdmin(app, admin, 'GET', '/admin/users');
        assert.equal(res.status, 200);
        assert.deepEqual(res.body.users.map((u) => u.email), [
            'admin@example.com',
            'alice@example.com',
            'bob@example.com',
            'carol@example.com',
        ]);
        assert.equal(res.body.users[0].role, 'admin');
        assert.equal(res.body.users[1].two_factor_enabled, false);
        assert.equal(res.body.next_after_id, null);
        const text = JSON.stringify(res.body);
        assert.ok(!text.includes('password'), 'no password field');
        assert.ok(!text.includes('scrypt'), 'no hash');
        assert.ok(!text.includes('system@ledger.internal'));
    });
});

test('users can be filtered by role and by a search text, and paged with a cursor (FR-9.1)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await world(app);
        const admins = await asAdmin(app, admin, 'GET', '/admin/users?role=admin');
        assert.deepEqual(admins.body.users.map((u) => u.email), ['admin@example.com']);
        const search = await asAdmin(app, admin, 'GET', '/admin/users?q=ALI');
        assert.deepEqual(search.body.users.map((u) => u.email), ['alice@example.com']);
        const page1 = await asAdmin(app, admin, 'GET', '/admin/users?limit=2');
        assert.equal(page1.body.users.length, 2);
        assert.equal(page1.body.next_after_id, page1.body.users[1].id);
        const page2 = await asAdmin(app, admin, 'GET', `/admin/users?limit=2&after_id=${page1.body.next_after_id}`);
        assert.deepEqual(page2.body.users.map((u) => u.email), ['bob@example.com', 'carol@example.com']);
        assert.equal(page2.body.next_after_id, null);
        assert.equal(alice.userId, page1.body.users[1].id);
    });
});

test('GET /admin/wallets lists wallets of every kind with balances and filters (FR-9.1)', async () => {
    await withApp(async (app) => {
        const { admin, alice, bob } = await world(app);
        const all = await asAdmin(app, admin, 'GET', '/admin/wallets');
        assert.equal(all.status, 200);
        // 4 user wallets plus the INR and USD system wallets
        assert.equal(all.body.wallets.length, 6);
        assert.ok(all.body.wallets.some((w) => w.kind === 'system' && w.account_number === 'SYS-INR'));
        const aliceWallet = all.body.wallets.find((w) => w.account_number === alice.wallet.account_number);
        assert.equal(aliceWallet.balance_minor, 750);
        assert.equal(aliceWallet.user_email, 'alice@example.com');

        const usd = await asAdmin(app, admin, 'GET', '/admin/wallets?currency=USD');
        assert.deepEqual(usd.body.wallets.map((w) => w.kind).sort(), ['system', 'user']);
        const system = await asAdmin(app, admin, 'GET', '/admin/wallets?kind=system');
        assert.deepEqual(system.body.wallets.map((w) => w.account_number), ['SYS-INR', 'SYS-USD']);
        const mine = await asAdmin(app, admin, 'GET', `/admin/wallets?user_id=${bob.userId}`);
        assert.deepEqual(mine.body.wallets.map((w) => w.account_number), [bob.wallet.account_number]);
        const one = await asAdmin(app, admin, 'GET', `/admin/wallets?account_number=${alice.wallet.account_number}`);
        assert.equal(one.body.wallets.length, 1);
    });
});

test('GET /admin/transactions lists every transaction type newest first with filters (FR-9.1)', async () => {
    await withApp(async (app) => {
        const { admin, alice, carol, transferId } = await world(app);
        await asAdmin(app, admin, 'POST', `/transfers/${transferId}/reverse`);
        const all = await asAdmin(app, admin, 'GET', '/admin/transactions');
        assert.equal(all.status, 200);
        // 2 fundings (alice, bob) + 1 transfer + 1 reversal
        assert.equal(all.body.transactions.length, 4);
        const [reversal, transfer] = all.body.transactions;
        assert.equal(reversal.type, 'reversal');
        assert.equal(reversal.reverses_id, transferId);
        assert.equal(reversal.from_account_number, carol.wallet.account_number);
        assert.equal(reversal.to_account_number, alice.wallet.account_number);
        assert.equal(transfer.id, transferId);
        assert.equal(transfer.reversed_by_id, reversal.id);
        assert.equal(transfer.amount_minor, 250);
        assert.equal(transfer.currency, 'INR');
        assert.equal(reversal.reversed_by_id, null);

        const onlyFunding = await asAdmin(app, admin, 'GET', '/admin/transactions?type=initial_funding');
        assert.equal(onlyFunding.body.transactions.length, 2);
        const byWallet = await asAdmin(app, admin, 'GET', `/admin/transactions?account_number=${carol.wallet.account_number}`);
        assert.deepEqual(byWallet.body.transactions.map((t) => t.type), ['reversal', 'transfer']);
        const byUser = await asAdmin(app, admin, 'GET', `/admin/transactions?user_id=${alice.userId}`);
        assert.equal(byUser.body.transactions.length, 3);

        const page1 = await asAdmin(app, admin, 'GET', '/admin/transactions?limit=3');
        assert.equal(page1.body.transactions.length, 3);
        const page2 = await asAdmin(app, admin, 'GET', `/admin/transactions?limit=3&before_id=${page1.body.next_before_id}`);
        assert.equal(page2.body.transactions.length, 1);
        assert.equal(page2.body.next_before_id, null);
    });
});

test('GET /admin/audit-log shows failed logins, denied requests and admin actions (FR-9.3)', async () => {
    await withApp(async (app) => {
        const { admin, alice, transferId } = await world(app);
        // a failed login
        await app.request('POST', '/auth/login', { account_number: alice.wallet.account_number, password: 'wrong password' });
        // a denied login request
        await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
        const pending = await app.request('POST', '/auth/login', {
            account_number: alice.wallet.account_number,
            password: TEST_PASSWORD,
        });
        await app.request('POST', `/auth/login-requests/${pending.body.login_request_id}/deny`, undefined, {
            headers: headersFor(alice.token),
        });
        // an admin action
        await asAdmin(app, admin, 'POST', `/transfers/${transferId}/reverse`);

        const res = await asAdmin(app, admin, 'GET', '/admin/audit-log');
        assert.equal(res.status, 200);
        assert.deepEqual(res.body.events.map((e) => e.event), ['TRANSFER_REVERSED', 'LOGIN_DENIED', 'LOGIN_FAILED']);
        assert.equal(res.body.events[0].actor_user_id, admin.userId);
        const text = JSON.stringify(res.body);
        assert.ok(!text.includes(TEST_PASSWORD) && !text.includes('wrong password'), 'no password in the log');

        const failed = await asAdmin(app, admin, 'GET', '/admin/audit-log?event=LOGIN_FAILED');
        assert.equal(failed.body.events.length, 1);
        const byActor = await asAdmin(app, admin, 'GET', `/admin/audit-log?actor_user_id=${admin.userId}`);
        assert.deepEqual(byActor.body.events.map((e) => e.event), ['TRANSFER_REVERSED']);
        const page1 = await asAdmin(app, admin, 'GET', '/admin/audit-log?limit=2');
        const page2 = await asAdmin(app, admin, 'GET', `/admin/audit-log?limit=2&before_id=${page1.body.next_before_id}`);
        assert.equal(page1.body.events.length + page2.body.events.length, 3);
    });
});

test('filters and limits are validated and bad values are a 400 (TQ-4)', async () => {
    await withApp(async (app) => {
        const { admin } = await world(app);
        const bad = [
            '/admin/users?role=boss',
            '/admin/users?limit=0',
            '/admin/users?limit=501',
            '/admin/users?after_id=abc',
            '/admin/wallets?currency=inr',
            '/admin/wallets?kind=other',
            '/admin/wallets?user_id=-1',
            '/admin/transactions?type=gift',
            '/admin/transactions?before_id=1.5',
            `/admin/transactions?account_number=${'9'.repeat(41)}`,
            '/admin/audit-log?actor_user_id=x',
            `/admin/audit-log?event=${'E'.repeat(61)}`,
        ];
        for (const path of bad) {
            const res = await asAdmin(app, admin, 'GET', path);
            assert.equal(res.status, 400, path);
            assert.equal(res.body.error.code, 'VALIDATION_ERROR');
        }
    });
});

test('SQL injection text in a filter is treated as plain data', async () => {
    await withApp(async (app) => {
        const { admin } = await world(app);
        const res = await asAdmin(app, admin, 'GET', `/admin/users?q=${encodeURIComponent("x' OR '1'='1")}`);
        assert.equal(res.status, 200);
        assert.deepEqual(res.body.users, []);
        const log = await asAdmin(app, admin, 'GET', `/admin/audit-log?event=${encodeURIComponent("' OR 1=1 --")}`);
        assert.deepEqual(log.body.events, []);
        assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 5);
    });
});

test('there is no way to edit a balance: no admin route accepts it and reconciliation stays PASS (FR-9.4)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await world(app);
        const id = app.db.prepare('SELECT id FROM wallets WHERE account_number = ?').get(alice.wallet.account_number).id;
        for (const [method, path] of [
            ['PATCH', `/admin/wallets/${id}`],
            ['PUT', `/admin/wallets/${id}`],
            ['POST', `/admin/wallets/${id}`],
            ['POST', `/admin/wallets/${id}/balance`],
            ['PATCH', `/wallets/${id}`],
            ['DELETE', `/admin/wallets/${id}`],
        ]) {
            const res = await asAdmin(app, admin, method, path, { balance_minor: 999999 });
            assert.equal(res.status, 404, `${method} ${path}`);
        }
        assert.equal(app.db.prepare('SELECT balance_minor FROM wallets WHERE id = ?').get(id).balance_minor, 750);
        assert.equal((await asAdmin(app, admin, 'GET', '/admin/reconcile')).body.status, 'PASS');
    });
});

test('an administrator sees pending login requests of all users (FR-9.2)', async () => {
    await withApp(async (app) => {
        const { admin, alice, bob } = await world(app);
        for (const user of [alice, bob]) {
            await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(user.token) });
            await app.request('POST', '/auth/login', { account_number: user.wallet.account_number, password: TEST_PASSWORD });
        }
        const res = await asAdmin(app, admin, 'GET', '/admin/login-requests');
        assert.equal(res.status, 200);
        assert.deepEqual(res.body.login_requests.map((r) => r.user_email), ['alice@example.com', 'bob@example.com']);
        assert.ok(res.body.login_requests.every((r) => r.status === 'PENDING'));
        assert.ok(!JSON.stringify(res.body).includes('poll'), 'no poll token or hash');
    });
});

test('an administrator can approve a pending login request, and the user can then collect the session (FR-9.2)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await world(app);
        await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
        const pending = await app.request('POST', '/auth/login', {
            account_number: alice.wallet.account_number,
            password: TEST_PASSWORD,
        });
        const id = pending.body.login_request_id;
        const approved = await asAdmin(app, admin, 'POST', `/admin/login-requests/${id}/approve`);
        assert.equal(approved.status, 200);
        assert.deepEqual(approved.body, { id, status: 'APPROVED' });
        const poll = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pending.body.poll_token });
        assert.equal(poll.body.status, 'APPROVED');
        assert.ok(poll.body.session_token);
        const row = app.db.prepare("SELECT actor_user_id, subject, detail FROM audit_log WHERE event = 'ADMIN_LOGIN_APPROVED'").get();
        assert.deepEqual({ ...row }, { actor_user_id: admin.userId, subject: `login request ${id}`, detail: `user ${alice.userId}` });
    });
});

test('an administrator can deny a pending login request, and it is audited (FR-9.2, FR-9.5)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await world(app);
        await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
        const pending = await app.request('POST', '/auth/login', {
            account_number: alice.wallet.account_number,
            password: TEST_PASSWORD,
        });
        const id = pending.body.login_request_id;
        const denied = await asAdmin(app, admin, 'POST', `/admin/login-requests/${id}/deny`);
        assert.deepEqual(denied.body, { id, status: 'DENIED' });
        const poll = await app.request('POST', `/auth/login-requests/${id}/poll`, { poll_token: pending.body.poll_token });
        assert.equal(poll.body.status, 'DENIED');
        assert.equal(poll.body.session_token, undefined);
        assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'ADMIN_LOGIN_DENIED'").get().n, 1);
        // closed, so a second decision is a conflict; an unknown id is a 404
        assert.equal((await asAdmin(app, admin, 'POST', `/admin/login-requests/${id}/approve`)).status, 409);
        assert.equal((await asAdmin(app, admin, 'POST', '/admin/login-requests/99999/approve')).status, 404);
    });
});

test('a request that has expired cannot be approved by an administrator (FR-7.3)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await world(app);
        await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
        const pending = await app.request('POST', '/auth/login', {
            account_number: alice.wallet.account_number,
            password: TEST_PASSWORD,
        });
        const id = pending.body.login_request_id;
        app.db.prepare('UPDATE login_requests SET expires_at = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', id);
        const res = await asAdmin(app, admin, 'POST', `/admin/login-requests/${id}/approve`);
        assert.equal(res.status, 409);
        assert.equal(res.body.error.code, 'LOGIN_REQUEST_CLOSED');
        assert.equal((await asAdmin(app, admin, 'GET', '/admin/login-requests')).body.login_requests.length, 0);
    });
});

test('a normal user still cannot decide another user\'s request through the user route', async () => {
    await withApp(async (app) => {
        const { alice, bob } = await world(app);
        await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
        const pending = await app.request('POST', '/auth/login', {
            account_number: alice.wallet.account_number,
            password: TEST_PASSWORD,
        });
        const res = await app.request('POST', `/auth/login-requests/${pending.body.login_request_id}/approve`, undefined, {
            headers: headersFor(bob.token),
        });
        assert.equal(res.status, 404);
    });
});

test('an administrator can turn 2FA off for a locked-out user, who can then log in (ADR-0005)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await world(app);
        await app.request('POST', '/auth/two-factor', { enabled: true }, { headers: headersFor(alice.token) });
        await app.request('POST', '/auth/logout', undefined, { headers: headersFor(alice.token) });
        const stuck = await app.request('POST', '/auth/login', { account_number: alice.wallet.account_number, password: TEST_PASSWORD });
        assert.equal(stuck.status, 202);

        const res = await asAdmin(app, admin, 'POST', `/admin/users/${alice.userId}/disable-two-factor`);
        assert.equal(res.status, 200);
        assert.deepEqual(res.body, { user_id: alice.userId, two_factor_enabled: false });
        const login = await app.request('POST', '/auth/login', { account_number: alice.wallet.account_number, password: TEST_PASSWORD });
        assert.equal(login.status, 200);
        assert.ok(login.body.session_token);
        const row = app.db.prepare("SELECT actor_user_id, subject FROM audit_log WHERE event = 'ADMIN_2FA_DISABLED'").get();
        assert.deepEqual({ ...row }, { actor_user_id: admin.userId, subject: `user ${alice.userId}` });
    });
});

test('turning 2FA off for an unknown user or the system user is a 404, a bad id a 400', async () => {
    await withApp(async (app) => {
        const { admin } = await world(app);
        const systemId = app.db.prepare("SELECT id FROM users WHERE email = 'system@ledger.internal'").get().id;
        assert.equal((await asAdmin(app, admin, 'POST', '/admin/users/99999/disable-two-factor')).status, 404);
        assert.equal((await asAdmin(app, admin, 'POST', `/admin/users/${systemId}/disable-two-factor`)).status, 404);
        assert.equal((await asAdmin(app, admin, 'POST', '/admin/users/abc/disable-two-factor')).status, 400);
        assert.equal(app.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE event = 'ADMIN_2FA_DISABLED'").get().n, 0);
    });
});
