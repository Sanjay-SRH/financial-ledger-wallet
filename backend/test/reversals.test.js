import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import {headersFor, makeAccount} from '../test-support/accounts.js';

async function withApp(fn){
    const app = await startApp();
    try{ await fn(app); }
    finally{ await app.close(); }
}
// alice (1000) sends 400 to bob(0). Returns the people and the transfer id.
async function setup(app, { amount = 400 } = {}) {
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 1000 });
    const bob = await makeAccount(app, { email: 'bob@example.com' });
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const res = await app.request(
        'POST', '/transfers',
        { from_account_number: alice.wallet.account_number, to_account_number: bob.wallet.account_number, amount_minor: amount },
        { headers: headersFor(alice.token, 'key-1') },
    );
    assert.equal(res.status, 201);
    return { alice, bob, admin, transferId: res.body.id };
}
function balance(db, wallet){
    return db.prepare('SELECT balance_minor FROM wallets WHERE id = ?').get(wallet.id).balance_minor;
}
function booksBalance(db) {
    const bad = db
        .prepare(
            `SELECT w.id FROM wallets w
                WHERE w.balance_minor != (SELECT COALESCE(SUM(CASE direction WHEN 'CREDIT' THEN amount_minor ELSE -amount_minor END), 0)
                                    FROM ledger_entries WHERE wallet_id = w.id)`,
        )
        .all();
    const total = db.prepare('SELECT COALESCE(SUM(balance_minor), 0) AS n FROM wallets').get().n;
    return bad.length === 0 && total === 0;
}

test('an administrator reverses a transfer: a new reversal transaction moves the money back (FR-4.2)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, bob, admin, transferId } = await setup({ db, request, ...rest });
        const res = await request('POST', `/transfers/${transferId}/reverse`, { note: '  sent by mistake  ' }, {
            headers: headersFor(admin.token),
        });
        assert.equal(res.status, 201);
        assert.equal(res.body.type, 'reversal');
        assert.equal(res.body.reverses_id, transferId);
        assert.equal(res.body.from_account_number, bob.wallet.account_number);
        assert.equal(res.body.to_account_number, alice.wallet.account_number);
        assert.equal(res.body.amount_minor, 400);
        assert.equal(res.body.note, 'sent by mistake');
        assert.equal(balance(db, alice.wallet), 1000);
        assert.equal(balance(db, bob.wallet), 0);
        assert.ok(booksBalance(db));

        const row = db.prepare('SELECT type, reverses_id FROM transactions WHERE id = ?').get(res.body.id);
        assert.deepEqual({ ...row }, { type: 'reversal', reverses_id: transferId });
        const entries = db
            .prepare('SELECT direction, amount_minor FROM ledger_entries WHERE transaction_id = ? ORDER BY direction')
            .all(res.body.id);
        assert.deepEqual(entries.map((e) => ({ ...e })), [
            { direction: 'CREDIT', amount_minor: 400 },
            { direction: 'DEBIT', amount_minor: 400 },
        ]);
    });
});
test('the original transfer and its entries are never changed by a reversal (FR-4.1)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { admin, transferId } = await setup({ db, request, ...rest });
        const before = JSON.stringify(db.prepare('SELECT * FROM ledger_entries WHERE transaction_id = ?').all(transferId));
        const txBefore = JSON.stringify(db.prepare('SELECT * FROM transactions WHERE id = ?').get(transferId));
        await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(JSON.stringify(db.prepare('SELECT * FROM ledger_entries WHERE transaction_id = ?').all(transferId)), before);
        assert.equal(JSON.stringify(db.prepare('SELECT * FROM transactions WHERE id = ?').get(transferId)), txBefore);
    });
});

test('without a note the reversal gets a default note, and no body is needed', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { admin, transferId } = await setup({ db, request, ...rest });
        const res = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(res.status, 201);
        assert.equal(res.body.note, `Reversal of transfer ${transferId}`);
    });
});

test('a transfer can be reversed only once (FR-4.3)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, admin, transferId } = await setup({ db, request, ...rest });
        const first = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(first.status, 201);
        const second = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(second.status, 409);
        assert.equal(second.body.error.code, 'ALREADY_REVERSED');
        assert.equal(balance(db, alice.wallet), 1000);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'reversal'").get().n, 1);
    });
});

test('two administrators reversing the same transfer at the same time give one reversal and one 409', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, bob, admin, transferId } = await setup({ db, request, ...rest });
        const admin2 = await makeAccount({ db, request, ...rest }, { email: 'admin2@example.com', role: 'admin' });
        const results = await Promise.all([
            request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) }),
            request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin2.token) }),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
        assert.equal(balance(db, alice.wallet), 1000);
        assert.equal(balance(db, bob.wallet), 0);
        assert.ok(booksBalance(db));
    });
});

test('a reversal is refused when the receiver no longer has the money, and nothing changes (FR-4.3)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, bob, admin, transferId } = await setup({ db, request, ...rest });
        // bob spends 300 of the 400 he received, so only 100 is left
        const carol = await makeAccount({ db, request, ...rest }, { email: 'carol@example.com' });
        const spend = await request(
            'POST', '/transfers',
            { from_account_number: bob.wallet.account_number, to_account_number: carol.wallet.account_number, amount_minor: 300 },
            { headers: headersFor(bob.token, 'key-bob') },
        );
        assert.equal(spend.status, 201);
        const res = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(res.status, 422);
        assert.equal(res.body.error.code, 'INSUFFICIENT_FUNDS');
        assert.equal(balance(db, alice.wallet), 600);
        assert.equal(balance(db, bob.wallet), 100);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'reversal'").get().n, 0);
        assert.ok(booksBalance(db));
    });
});

test('a refused reversal can be tried again after the receiver has the money again', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, bob, admin, transferId } = await setup({ db, request, ...rest });
        const carol = await makeAccount({ db, request, ...rest }, { email: 'carol@example.com' });
        await request(
            'POST',
            '/transfers',
            { from_account_number: bob.wallet.account_number, to_account_number: carol.wallet.account_number, amount_minor: 300 },
            { headers: headersFor(bob.token, 'key-bob') },
        );
        assert.equal((await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) })).status, 422);
        await request(
            'POST',
            '/transfers',
            { from_account_number: carol.wallet.account_number, to_account_number: bob.wallet.account_number, amount_minor: 300 },
            { headers: headersFor(carol.token, 'key-carol') },
        );
        const res = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(res.status, 201);
        assert.equal(balance(db, alice.wallet), 1000);
    });
});

test('only transfers can be reversed: funding, reversals and unknown ids give 404', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { admin, transferId } = await setup({ db, request, ...rest });
        const funding = db.prepare("SELECT id FROM transactions WHERE type = 'initial_funding' LIMIT 1").get().id;
        const reversal = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        for (const id of [funding, reversal.body.id, 99999]) {
            const res = await request('POST', `/transfers/${id}/reverse`, undefined, { headers: headersFor(admin.token) });
            assert.equal(res.status, 404, `id ${id}`);
            assert.equal(res.body.error.code, 'TRANSFER_NOT_FOUND');
        }
    });
});

test('a malformed id or note is a 400 and changes nothing', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { admin, transferId } = await setup({ db, request, ...rest });
        const bad = await request('POST', '/transfers/abc/reverse', undefined, { headers: headersFor(admin.token) });
        assert.equal(bad.status, 400);
        for (const body of [[], 'text', { note: 5 }, { note: '   ' }, { note: 'x'.repeat(201) }]) {
            const res = await request('POST', `/transfers/${transferId}/reverse`, body, { headers: headersFor(admin.token) });
            assert.equal(res.status, 400, JSON.stringify(body).slice(0, 40));
        }
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'reversal'").get().n, 0);
    });
});

test('only an administrator can reverse: no login gives 401, a normal user gives 403 (NFR-9)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, bob, transferId } = await setup({ db, request, ...rest });
        assert.equal((await request('POST', `/transfers/${transferId}/reverse`)).status, 401);
        // neither the sender nor the receiver of the transfer may reverse it
        for (const user of [alice, bob]) {
            const res = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(user.token) });
            assert.equal(res.status, 403);
        }
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'reversal'").get().n, 0);
    });
});

test('a reversal is written to the audit log with the administrator as actor (FR-9.5)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { admin, transferId } = await setup({ db, request, ...rest });
        const res = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        const row = db.prepare("SELECT actor_user_id, subject, detail FROM audit_log WHERE event = 'TRANSFER_REVERSED'").get();
        assert.deepEqual({ ...row }, {
            actor_user_id: admin.userId,
            subject: `transfer ${transferId}`,
            detail: `reversal ${res.body.id}`,
        });
    });
});

test('a failure in the middle of a reversal rolls everything back (NFR-5)', async () => {
    await withApp(async ({ db, request, ...rest }) => {
        const { alice, bob, admin, transferId } = await setup({ db, request, ...rest });
        // make the audit write fail, which happens after the balances were changed
        db.exec('CREATE TRIGGER break_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, \'broken\'); END;');
        const res = await request('POST', `/transfers/${transferId}/reverse`, undefined, { headers: headersFor(admin.token) });
        assert.equal(res.status, 500);
        db.exec('DROP TRIGGER break_audit');
        assert.equal(balance(db, alice.wallet), 600);
        assert.equal(balance(db, bob.wallet), 400);
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'reversal'").get().n, 0);
        assert.ok(booksBalance(db));
    });
});