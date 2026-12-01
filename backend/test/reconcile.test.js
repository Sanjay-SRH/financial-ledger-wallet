import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import {headersFor, makeAccount} from '../test-support/accounts.js';
import { insertEntry, insertTransaction } from '../test-support/helpers.js';

async function withApp(fn){
    const app = await startApp();
    try{ await fn(app); }
    finally{ await app.close(); }
}
// Three wallets, some funding, two transfers and one reversal: a busy but correct ledger.
async function busyLedger(app){
    const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 1000 });
    const bob = await makeAccount(app, { email: 'bob@example.com', funding: 500 });
    const send = (from, to, amount, key) =>
        app.request(
            'POST', '/transfers',
            { from_account_number: from.wallet.account_number, to_account_number: to.wallet.account_number, amount_minor: amount },
            { headers: headersFor(from.token, key) },
        );
    await send(alice, bob, 300, 'k1');
    const second = await send(bob, alice, 100, 'k2');
    await app.request('POST', `/transfers/${second.body.id}/reverse`, undefined, { headers: headersFor(admin.token) });
    return { admin, alice, bob };
}

const get = (app, token) => app.request('GET', '/admin/reconcile', undefined, { headers: headersFor(token) });

test('an empty ledger passes with zero totals (FR-5.3)', async () => {
    await withApp(async (app) => {
        const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
        const res = await get(app, admin.token);
        assert.equal(res.status, 200);
        assert.equal(res.body.status, 'PASS');
        assert.equal(res.body.totals.ledger_entries, 0);
        assert.equal(res.body.totals.total_credits_minor, 0);
        assert.equal(res.body.totals.total_debits_minor, 0);
        assert.deepEqual(res.body.wallet_mismatches, []);
        assert.deepEqual(res.body.unbalanced_transactions, []);
    });
});

test('a ledger with funding, transfers and a reversal passes and shows the totals (FR-5.1, FR-5.3)', async () => {
    await withApp(async (app) => {
        const { admin } = await busyLedger(app);
        const res = await get(app, admin.token);
        assert.equal(res.status, 200);
        assert.equal(res.body.status, 'PASS');
        assert.equal(res.body.ledger_balanced, true);
        // 2 fundings + 2 transfers + 1 reversal = 5 transactions, each with 2 entries
        assert.equal(res.body.totals.transactions, 5);
        assert.equal(res.body.totals.ledger_entries, 10);
        // 2 user wallets + the admin wallet + the INR system wallet
        assert.equal(res.body.totals.wallets, 4);
        assert.equal(res.body.totals.total_credits_minor, res.body.totals.total_debits_minor);
        assert.equal(res.body.totals.total_credits_minor, 1500 + 300 + 100 + 100);
        assert.ok(!Number.isNaN(Date.parse(res.body.checked_at)));
    });
});

test('a wallet whose stored balance differs from its ledger is listed, and the result is FAIL (FR-5.2)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await busyLedger(app);
        const ledgerBalance = app.db
            .prepare(
                `SELECT SUM(CASE direction WHEN 'CREDIT' THEN amount_minor ELSE -amount_minor END) AS n
                FROM ledger_entries WHERE wallet_id = ?`,
            )
            .get(alice.wallet.id).n;
        // Damage the stored balance directly in the database (the API can never do this).
        app.db.prepare('UPDATE wallets SET balance_minor = balance_minor + 50 WHERE id = ?').run(alice.wallet.id);
        const res = await get(app, admin.token);
        assert.equal(res.body.status, 'FAIL');
        assert.equal(res.body.ledger_balanced, true);
        assert.equal(res.body.wallet_mismatches.length, 1);
        assert.deepEqual({ ...res.body.wallet_mismatches[0] }, {
            wallet_id: alice.wallet.id,
            account_number: alice.wallet.account_number,
            stored_balance_minor: ledgerBalance + 50,
            ledger_balance_minor: ledgerBalance,
            difference_minor: 50,
        });
    });
});

test('every mismatching wallet is listed, not only the first (FR-5.2)', async () => {
    await withApp(async (app) => {
        const { admin, alice, bob } = await busyLedger(app);
        app.db.prepare('UPDATE wallets SET balance_minor = balance_minor - 1 WHERE id = ?').run(alice.wallet.id);
        app.db.prepare('UPDATE wallets SET balance_minor = balance_minor + 2 WHERE id = ?').run(bob.wallet.id);
        const res = await get(app, admin.token);
        assert.equal(res.body.status, 'FAIL');
        assert.deepEqual(res.body.wallet_mismatches.map((m) => m.difference_minor), [-1, 2]);
    });
});

test('credits that do not equal debits give FAIL and name the unbalanced transaction (FR-5.1)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await busyLedger(app);
        // A one-sided entry written straight into the database, balance kept in step so only FR-5.1 fails.
        const tx = insertTransaction(app.db, 'transfer');
        insertEntry(app.db, { transactionId: tx, walletId: alice.wallet.id, direction: 'CREDIT', amount: 70 });
        app.db.prepare('UPDATE wallets SET balance_minor = balance_minor + 70 WHERE id = ?').run(alice.wallet.id);
        const res = await get(app, admin.token);
        assert.equal(res.body.status, 'FAIL');
        assert.equal(res.body.ledger_balanced, false);
        assert.equal(res.body.totals.total_credits_minor - res.body.totals.total_debits_minor, 70);
        assert.deepEqual(res.body.wallet_mismatches, []);
        assert.deepEqual(res.body.unbalanced_transactions.map((t) => ({ ...t })), [
            { transaction_id: tx, credits_minor: 70, debits_minor: 0 },
        ]);
    });
});

test('reconciliation never repairs anything (FR-5)', async () => {
    await withApp(async (app) => {
        const { admin, alice } = await busyLedger(app);
        app.db.prepare('UPDATE wallets SET balance_minor = balance_minor + 50 WHERE id = ?').run(alice.wallet.id);
        const snapshot = () =>
            JSON.stringify([
                app.db.prepare('SELECT * FROM wallets ORDER BY id').all(),
                app.db.prepare('SELECT * FROM ledger_entries ORDER BY id').all(),
                app.db.prepare('SELECT * FROM transactions ORDER BY id').all(),
            ]);
        const before = snapshot();
        await get(app, admin.token);
        await get(app, admin.token);
        assert.equal(snapshot(), before);
        assert.equal((await get(app, admin.token)).body.status, 'FAIL');
    });
});

test('only administrators can reconcile: no login gives 401, a normal user 403 (FR-5.4, NFR-9)', async () => {
    await withApp(async (app) => {
        const { alice } = await busyLedger(app);
        assert.equal((await app.request('GET', '/admin/reconcile')).status, 401);
        const res = await get(app, alice.token);
        assert.equal(res.status, 403);
        assert.equal(res.body.error.code, 'FORBIDDEN');
    });
});

test('running the check is written to the audit log with the administrator as actor (FR-9.5)', async () => {
    await withApp(async (app) => {
        const { admin } = await busyLedger(app);
        await get(app, admin.token);
        const row = app.db.prepare("SELECT actor_user_id, detail FROM audit_log WHERE event = 'ADMIN_RECONCILE'").get();
        assert.equal(row.actor_user_id, admin.userId);
        assert.match(row.detail, /^PASS: 0 wallet mismatch/);
    });
});

test('the check passes again after many parallel transfers and some reversals (NFR-4)', async () => {
    await withApp(async (app) => {
        const { admin, alice, bob } = await busyLedger(app);
        const sends = [];
        for (let i = 0; i < 20; i++) {
            const [from, to] = i % 2 === 0 ? [alice, bob] : [bob, alice];
            sends.push(
                app.request(
                    'POST', '/transfers',
                    { from_account_number: from.wallet.account_number, to_account_number: to.wallet.account_number, amount_minor: 10 + i },
                    { headers: headersFor(from.token, `bulk-${i}`) },
                ),
            );
        }
        const results = await Promise.all(sends);
        const done = results.filter((r) => r.status === 201);
        for (const r of done.slice(0, 5)) {
            await app.request('POST', `/transfers/${r.body.id}/reverse`, undefined, { headers: headersFor(admin.token) });
        }
        const res = await get(app, admin.token);
        assert.equal(res.body.status, 'PASS');
    });
});