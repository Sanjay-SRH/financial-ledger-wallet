import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { headersFor, makeAccount } from '../test-support/accounts.js';

async function withApp(fn) {
  const app = await startApp();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

const send = (app, from, to, amount, key, extra = {}) =>
  app.request(
    'POST',
    '/transfers',
    { from_account_number: from.wallet.account_number, to_account_number: to.wallet.account_number, amount_minor: amount, ...extra },
    { headers: headersFor(from.token, key) },
  );

const get = (app, user, path) => app.request('GET', path, undefined, { headers: headersFor(user.token) });

// alice 1000, bob 0, carol 0 and an administrator. alice sends 300 to bob and 100 to carol.
async function world(app) {
  const alice = await makeAccount(app, { email: 'alice@example.com', funding: 1000 });
  const bob = await makeAccount(app, { email: 'bob@example.com' });
  const carol = await makeAccount(app, { email: 'carol@example.com' });
  const admin = await makeAccount(app, { email: 'admin@example.com', role: 'admin' });
  const first = await send(app, alice, bob, 300, 'k1', { note: 'rent' });
  const second = await send(app, alice, carol, 100, 'k2');
  return { alice, bob, carol, admin, first: first.body.id, second: second.body.id };
}

test('every history route needs a login', async () => {
  await withApp(async (app) => {
    for (const path of ['/me/wallets', '/me/wallets/1', '/me/wallets/1/history', '/me/wallets/1/statement.csv']) {
      assert.equal((await app.request('GET', path)).status, 401, path);
    }
  });
});

test('GET /me/wallets shows the balance next to the ledger sum and says it is verified (FR-8.1)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await world(app);
    const res = await get(app, alice, '/me/wallets');
    assert.equal(res.status, 200);
    assert.equal(res.body.wallets.length, 1);
    const w = res.body.wallets[0];
    assert.equal(w.account_number, alice.wallet.account_number);
    assert.equal(w.balance_minor, 600);
    assert.equal(w.ledger_balance_minor, 600);
    assert.equal(w.verified, true);
    assert.equal((await get(app, bob, '/me/wallets')).body.wallets[0].balance_minor, 300);
  });
});

test('a damaged stored balance is shown as not verified (FR-8.1)', async () => {
  await withApp(async (app) => {
    const { alice } = await world(app);
    app.db.prepare('UPDATE wallets SET balance_minor = balance_minor + 5 WHERE id = ?').run(alice.wallet.id);
    const w = (await get(app, alice, `/me/wallets/${alice.wallet.id}`)).body;
    assert.equal(w.balance_minor, 605);
    assert.equal(w.ledger_balance_minor, 600);
    assert.equal(w.verified, false);
  });
});

test('a user sees only their own wallets, never another user\'s or a system wallet (FR-8.3, NFR-10)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await world(app);
    const mine = (await get(app, bob, '/me/wallets')).body.wallets;
    assert.deepEqual(mine.map((w) => w.account_number), [bob.wallet.account_number]);
    const systemId = app.db.prepare("SELECT id FROM wallets WHERE kind = 'system'").get().id;
    for (const id of [alice.wallet.id, systemId, 99999]) {
      for (const suffix of ['', '/history', '/statement.csv']) {
        const res = await get(app, bob, `/me/wallets/${id}${suffix}`);
        assert.equal(res.status, 404, `wallet ${id}${suffix}`);
        assert.equal(res.body?.error?.code, 'WALLET_NOT_FOUND');
      }
    }
    assert.equal((await get(app, bob, '/me/wallets/abc')).status, 400);
  });
});

test('an administrator also sees only their own wallets here (the admin API has the full lists)', async () => {
  await withApp(async (app) => {
    const { alice, admin } = await world(app);
    assert.deepEqual((await get(app, admin, '/me/wallets')).body.wallets.map((w) => w.account_number), [admin.wallet.account_number]);
    assert.equal((await get(app, admin, `/me/wallets/${alice.wallet.id}`)).status, 404);
  });
});

test('history lists debits and credits newest first with date, amount, status and other party (FR-8.2)', async () => {
  await withApp(async (app) => {
    const { alice, bob, carol } = await world(app);
    const res = await get(app, alice, `/me/wallets/${alice.wallet.id}/history`);
    assert.equal(res.status, 200);
    const [toCarol, toBob, funding] = res.body.entries;
    assert.equal(toCarol.type, 'transfer');
    assert.equal(toCarol.direction, 'DEBIT');
    assert.equal(toCarol.amount_minor, 100);
    assert.equal(toCarol.currency, 'INR');
    assert.equal(toCarol.status, 'COMPLETED');
    assert.deepEqual(toCarol.other_party, { account_number: carol.wallet.account_number, name: 'carol' });
    assert.equal(toBob.note, 'rent');
    assert.deepEqual(toBob.other_party, { account_number: bob.wallet.account_number, name: 'bob' });
    assert.ok(!Number.isNaN(Date.parse(toBob.created_at)));
    assert.equal(funding.type, 'initial_funding');
    assert.equal(funding.direction, 'CREDIT');
    assert.equal(funding.amount_minor, 1000);
    assert.equal(funding.other_party.name, 'System');
    assert.equal(res.body.next_before_id, null);

    const bobHistory = (await get(app, bob, `/me/wallets/${bob.wallet.id}/history`)).body.entries;
    assert.equal(bobHistory.length, 1);
    assert.equal(bobHistory[0].direction, 'CREDIT');
    assert.equal(bobHistory[0].other_party.account_number, alice.wallet.account_number);
  });
});

test('a reversed transfer is marked REVERSED and its reversal REVERSAL, for both users (FR-8.2)', async () => {
  await withApp(async (app) => {
    const { alice, bob, admin, first } = await world(app);
    const reversal = await app.request('POST', `/transfers/${first}/reverse`, undefined, { headers: headersFor(admin.token) });
    assert.equal(reversal.status, 201);
    for (const [user, directions] of [[alice, ['CREDIT', 'DEBIT']], [bob, ['DEBIT', 'CREDIT']]]) {
      const entries = (await get(app, user, `/me/wallets/${user.wallet.id}/history`)).body.entries;
      const rev = entries.find((e) => e.type === 'reversal');
      const orig = entries.find((e) => e.transaction_id === first);
      assert.equal(rev.status, 'REVERSAL');
      assert.equal(orig.status, 'REVERSED');
      assert.equal(rev.direction, directions[0]);
      assert.equal(orig.direction, directions[1]);
    }
    const w = (await get(app, alice, `/me/wallets/${alice.wallet.id}`)).body;
    assert.equal(w.balance_minor, 900);
    assert.equal(w.verified, true);
  });
});

test('history is paged with a cursor and the limit is validated', async () => {
  await withApp(async (app) => {
    const { alice } = await world(app);
    const path = `/me/wallets/${alice.wallet.id}/history`;
    const page1 = (await get(app, alice, `${path}?limit=2`)).body;
    assert.equal(page1.entries.length, 2);
    assert.equal(page1.next_before_id, page1.entries[1].id);
    const page2 = (await get(app, alice, `${path}?limit=2&before_id=${page1.next_before_id}`)).body;
    assert.deepEqual(page2.entries.map((e) => e.type), ['initial_funding']);
    assert.equal(page2.next_before_id, null);
    for (const bad of ['limit=0', 'limit=201', 'limit=x', 'before_id=0', 'before_id=1.5']) {
      assert.equal((await get(app, alice, `${path}?${bad}`)).status, 400, bad);
    }
  });
});

test('the statement is a CSV download of the wallet\'s entries (FR-8.4)', async () => {
  await withApp(async (app) => {
    const { alice, bob } = await world(app);
    const res = await get(app, alice, `/me/wallets/${alice.wallet.id}/statement.csv`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.equal(res.headers.get('content-disposition'), `attachment; filename="statement-${alice.wallet.account_number}.csv"`);
    const lines = res.text.split('\r\n');
    assert.equal(lines[0], 'date,transaction_id,type,status,direction,amount_minor,currency,other_account_number,other_name,note');
    assert.equal(lines.length, 5, 'header, 3 entries and the final line break');
    assert.equal(lines[4], '');
    const cells = lines[2].split(',');
    assert.equal(cells[2], 'transfer');
    assert.equal(cells[3], 'COMPLETED');
    assert.equal(cells[4], 'DEBIT');
    assert.equal(cells[5], '300');
    assert.equal(cells[6], 'INR');
    assert.equal(cells[7], bob.wallet.account_number);
    assert.equal(cells[9], 'rent');
    assert.ok(!res.text.includes('-300'), 'amounts are positive, the direction column tells debit from credit');
  });
});

test('a name or note that could run as a spreadsheet formula is made safe in the statement (FR-8.4)', async () => {
  await withApp(async (app) => {
    const alice = await makeAccount(app, { email: 'alice@example.com', funding: 1000 });
    const mallory = await makeAccount(app, { email: 'mallory@example.com' });
    app.db.prepare('UPDATE users SET name = ? WHERE id = ?').run('=HYPERLINK("http://evil.test","click")', mallory.userId);
    await send(app, alice, mallory, 50, 'k1', { note: '@SUM(1+1), "quoted"' });
    const res = await get(app, alice, `/me/wallets/${alice.wallet.id}/statement.csv`);
    assert.ok(res.text.includes('"\'=HYPERLINK(""http://evil.test"",""click"")"'), res.text);
    assert.ok(res.text.includes('"\'@SUM(1+1), ""quoted"""'), res.text);
    assert.ok(!/(^|,)=HYPERLINK/m.test(res.text), 'no cell starts with =');
  });
});

test('an empty wallet gives a statement with only the header', async () => {
  await withApp(async (app) => {
    const bob = await makeAccount(app, { email: 'bob@example.com' });
    const res = await get(app, bob, `/me/wallets/${bob.wallet.id}/statement.csv`);
    assert.equal(res.status, 200);
    assert.equal(res.text.split('\r\n').length, 2);
    const history = await get(app, bob, `/me/wallets/${bob.wallet.id}/history`);
    assert.deepEqual(history.body, { entries: [], next_before_id: null });
  });
});
