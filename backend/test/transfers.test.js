import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { headersFor, makeAccount } from '../test-support/accounts.js';
import { hashTransferRequest } from '../src/services/transfers.js';
import { MAX_AMOUNT_MINOR } from '../src/http/validate.js';

async function withApp(fn) {
  const app = await startApp();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

// Two logged-in users with INR wallets: alice has 1000, bob has 0.
async function aliceAndBob(app, { aliceFunds = 1000 } = {}) {
  const alice = await makeAccount(app, { email: 'alice@example.com', funding: aliceFunds });
  const bob = await makeAccount(app, { email: 'bob@example.com' });
  return { alice, bob };
}

function body(from, to, amount, extra = {}) {
  return { from_account_number: from.wallet.account_number, to_account_number: to.wallet.account_number, amount_minor: amount, ...extra };
}

function balance(db, wallet) {
  return db.prepare('SELECT balance_minor FROM wallets WHERE id = ?').get(wallet.id).balance_minor;
}

function counts(db) {
  return {
    transactions: db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE type = 'transfer'").get().n,
    entries: db.prepare('SELECT COUNT(*) AS n FROM ledger_entries').get().n,
    keys: db.prepare('SELECT COUNT(*) AS n FROM idempotency_keys').get().n,
  };
}

// The books must always balance: every wallet equals its credits minus its debits, and all
// balances together (system wallets included) add up to zero (NFR-4).
function assertBooksBalance(db) {
  const rows = db
    .prepare(
      `SELECT w.id, w.balance_minor,
              COALESCE(SUM(CASE le.direction WHEN 'CREDIT' THEN le.amount_minor ELSE -le.amount_minor END), 0) AS from_ledger
         FROM wallets w LEFT JOIN ledger_entries le ON le.wallet_id = w.id
        GROUP BY w.id`,
    )
    .all();
  for (const r of rows) assert.equal(r.balance_minor, r.from_ledger, `wallet ${r.id} differs from its ledger`);
  assert.equal(rows.reduce((sum, r) => sum + r.balance_minor, 0), 0);
}

test('a transfer moves the money and writes one transaction with a DEBIT and a CREDIT (FR-2.6)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const res = await request('POST', '/transfers', body(alice, bob, 300, { note: '  rent  ' }), {
      headers: headersFor(alice.token, 'key-1'),
    });
    assert.equal(res.status, 201);
    assert.deepEqual(Object.keys(res.body).sort(), ['amount_minor', 'created_at', 'currency', 'from_account_number', 'id', 'note', 'to_account_number', 'type']);
    assert.equal(res.body.type, 'transfer');
    assert.equal(res.body.amount_minor, 300);
    assert.equal(res.body.currency, 'INR');
    assert.equal(res.body.note, 'rent');
    assert.equal(res.body.from_account_number, alice.wallet.account_number);
    assert.equal(res.body.to_account_number, bob.wallet.account_number);

    assert.equal(balance(db, alice.wallet), 700);
    assert.equal(balance(db, bob.wallet), 300);

    const entries = db.prepare('SELECT wallet_id, direction, amount_minor FROM ledger_entries WHERE transaction_id = ?').all(res.body.id);
    assert.equal(entries.length, 2);
    assert.deepEqual(entries.find((e) => e.direction === 'DEBIT'), { wallet_id: alice.wallet.id, direction: 'DEBIT', amount_minor: 300 });
    assert.deepEqual(entries.find((e) => e.direction === 'CREDIT'), { wallet_id: bob.wallet.id, direction: 'CREDIT', amount_minor: 300 });
    assertBooksBalance(db);
  });
});

test('a request without an Idempotency-Key is rejected and changes nothing (FR-2.1)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const before = counts(db);
    for (const headers of [headersFor(alice.token), headersFor(alice.token, ''), headersFor(alice.token, '   ')]) {
      const res = await request('POST', '/transfers', body(alice, bob, 100), { headers });
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
    }
    assert.deepEqual(counts(db), before);
    assert.equal(balance(db, alice.wallet), 1000);
  });
});

test('an Idempotency-Key with spaces, control characters or more than 255 characters is rejected', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    for (const key of ['has space', 'x'.repeat(256), 'caf\u00e9']) {
      const res = await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor(alice.token, key) });
      assert.equal(res.status, 400, key);
    }
    assert.equal(counts(db).transactions, 0);
  });
});

test('the same key and the same body returns the stored answer and moves no money (FR-2.3)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const headers = headersFor(alice.token, 'key-same');
    const first = await request('POST', '/transfers', body(alice, bob, 300), { headers });
    const second = await request('POST', '/transfers', body(alice, bob, 300), { headers });
    const third = await request('POST', '/transfers', body(alice, bob, 300), { headers });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.deepEqual(second.body, first.body);
    assert.deepEqual(third.body, first.body);
    assert.equal(counts(db).transactions, 1);
    assert.equal(counts(db).entries, 4); // 2 for the funding, 2 for the transfer
    assert.equal(balance(db, alice.wallet), 700);
    assert.equal(balance(db, bob.wallet), 300);
  });
});

test('the same key with a different body is a conflict and changes nothing (FR-2.4)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const carol = await makeAccount({ db, request }, { email: 'carol@example.com' });
    const headers = headersFor(alice.token, 'key-conflict');
    await request('POST', '/transfers', body(alice, bob, 300), { headers });
    const before = counts(db);

    const other = [body(alice, bob, 301), body(alice, carol, 300), body(alice, bob, 300, { note: 'different' })];
    for (const changed of other) {
      const res = await request('POST', '/transfers', changed, { headers });
      assert.equal(res.status, 409);
      assert.equal(res.body.error.code, 'IDEMPOTENCY_KEY_REUSED');
    }
    assert.deepEqual(counts(db), before);
    assert.equal(balance(db, alice.wallet), 700);
    assert.equal(balance(db, carol.wallet), 0);
  });
});

test('the key is stored with the request hash and the response (FR-2.2)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const res = await request('POST', '/transfers', body(alice, bob, 250), { headers: headersFor(alice.token, 'key-stored') });
    const row = db.prepare("SELECT * FROM idempotency_keys WHERE key = 'key-stored'").get();
    assert.match(row.request_hash, /^[0-9a-f]{64}$/);
    assert.equal(row.status, 'completed');
    assert.equal(row.response_code, 201);
    assert.deepEqual(JSON.parse(row.response_body), res.body);
    assert.equal(
      row.request_hash,
      hashTransferRequest({ fromAccountNumber: alice.wallet.account_number, toAccountNumber: bob.wallet.account_number, amountMinor: 250, note: null }),
    );
  });
});

test('field order and spaces in the JSON do not change the request hash', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const headers = headersFor(alice.token, 'key-order');
    const a = alice.wallet.account_number;
    const b = bob.wallet.account_number;
    const first = await request('POST', '/transfers', body(alice, bob, 120), { headers });
    const reordered = `{ "amount_minor":120,\n  "to_account_number" : "${b}", "from_account_number":"${a}" }`;
    const second = await request('POST', '/transfers', undefined, { rawBody: reordered, headers });
    assert.equal(second.status, 201);
    assert.deepEqual(second.body, first.body);
    assert.equal(counts(db).transactions, 1);
  });
});

test('hashTransferRequest is stable and changes with every field (TQ-1)', () => {
  const base = { fromAccountNumber: '111111111111', toAccountNumber: '222222222222', amountMinor: 100, note: null };
  const hash = hashTransferRequest(base);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hashTransferRequest({ ...base }), hash);
  assert.equal(hashTransferRequest({ ...base, note: undefined }), hash);
  for (const changed of [
    { fromAccountNumber: '333333333333' },
    { toAccountNumber: '333333333333' },
    { amountMinor: 101 },
    { note: 'hello' },
  ]) {
    assert.notEqual(hashTransferRequest({ ...base, ...changed }), hash);
  }
});

test('invalid amounts are rejected with VALIDATION_ERROR, change nothing and store no key (FR-2.5)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const bad = [0, -5, 1.5, '100', null, true, [], MAX_AMOUNT_MINOR + 1, Number.MAX_SAFE_INTEGER + 2, undefined];
    for (const amount of bad) {
      const payload = body(alice, bob, amount);
      const res = await request('POST', '/transfers', payload, { headers: headersFor(alice.token, 'key-bad-amount') });
      assert.equal(res.status, 400, String(amount));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });
    // The same key is still free for a valid request.
    const ok = await request('POST', '/transfers', body(alice, bob, 10), { headers: headersFor(alice.token, 'key-bad-amount') });
    assert.equal(ok.status, 201);
  });
});

test('missing or malformed fields and bodies are rejected (TQ-4)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const headers = headersFor(alice.token, 'key-malformed');
    const good = body(alice, bob, 10);
    const bad = [
      { ...good, from_account_number: undefined },
      { ...good, to_account_number: undefined },
      { ...good, to_account_number: 12345 },
      { ...good, from_account_number: '' },
      { ...good, note: 'x'.repeat(201) },
      { ...good, note: 5 },
    ];
    for (const payload of bad) {
      const res = await request('POST', '/transfers', payload, { headers });
      assert.equal(res.status, 400, JSON.stringify(payload));
    }
    for (const rawBody of ['[1,2]', '"text"', 'null', '{broken']) {
      const res = await request('POST', '/transfers', undefined, { rawBody, headers });
      assert.equal(res.status, 400, rawBody);
    }
    assert.equal((await request('POST', '/transfers', undefined, { headers })).status, 400);
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });
  });
});

test('sending to the same wallet is rejected and changes nothing (FR-2.5)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice } = await aliceAndBob({ db, request });
    const res = await request('POST', '/transfers', body(alice, alice, 100), { headers: headersFor(alice.token, 'key-self') });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'SAME_ACCOUNT');
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });
  });
});

test('a currency mismatch is rejected and changes nothing (FR-2.5)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice } = await aliceAndBob({ db, request });
    const dave = await makeAccount({ db, request }, { email: 'dave@example.com', currency: 'USD' });
    const res = await request('POST', '/transfers', body(alice, dave, 100), { headers: headersFor(alice.token, 'key-currency') });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'CURRENCY_MISMATCH');
    assert.equal(balance(db, alice.wallet), 1000);
    assert.equal(balance(db, dave.wallet), 0);
    assert.equal(counts(db).transactions, 0);
  });
});

test('insufficient funds is rejected, changes nothing and stores no key, so a later retry can succeed (FR-2.5)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request }, { aliceFunds: 100 });
    const headers = headersFor(alice.token, 'key-poor');
    const res = await request('POST', '/transfers', body(alice, bob, 101), { headers });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'INSUFFICIENT_FUNDS');
    assert.equal(balance(db, alice.wallet), 100);
    assert.equal(balance(db, bob.wallet), 0);
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });

    // Sending exactly the whole balance is allowed, and leaves zero.
    const exact = await request('POST', '/transfers', body(alice, bob, 100), { headers });
    assert.equal(exact.status, 201);
    assert.equal(balance(db, alice.wallet), 0);
    assertBooksBalance(db);
  });
});

test('an unknown receiver, an unknown sender and a system wallet are all 404', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const headers = headersFor(alice.token, 'key-404');
    const unknownReceiver = await request('POST', '/transfers', { ...body(alice, bob, 10), to_account_number: '999999999999' }, { headers });
    assert.equal(unknownReceiver.status, 404);
    assert.equal(unknownReceiver.body.error.code, 'WALLET_NOT_FOUND');
    const systemReceiver = await request('POST', '/transfers', { ...body(alice, bob, 10), to_account_number: 'SYS-INR' }, { headers });
    assert.equal(systemReceiver.status, 404);
    const unknownSender = await request('POST', '/transfers', { ...body(alice, bob, 10), from_account_number: '999999999999' }, { headers });
    assert.equal(unknownSender.status, 404);
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });
  });
});

test('a user cannot send money from someone else\'s wallet', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const res = await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor(bob.token, 'key-steal') });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
    assert.equal(balance(db, alice.wallet), 1000);
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });
  });
});

test('another user who reuses a key cannot read the stored answer', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor(alice.token, 'key-shared') });
    const replay = await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor(bob.token, 'key-shared') });
    assert.equal(replay.status, 403);
    assert.equal(replay.body.error.code, 'FORBIDDEN');
    // Keys belong to one user: bob can use the same text for his own, different transfer.
    const own = await request('POST', '/transfers', body(bob, alice, 50), { headers: headersFor(bob.token, 'key-shared') });
    assert.equal(own.status, 201);
    // ... and alice's key still returns alice's stored answer, not bob's.
    const again = await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor(alice.token, 'key-shared') });
    assert.equal(again.status, 201);
    assert.notEqual(again.body.id, own.body.id);
    // The same user reusing the key for a different request is still refused.
    const conflict = await request('POST', '/transfers', body(bob, alice, 60), { headers: headersFor(bob.token, 'key-shared') });
    assert.equal(conflict.status, 409);
    assert.ok(!JSON.stringify(conflict.body).includes(alice.wallet.account_number));
  });
});

test('transfers need a login', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const none = await request('POST', '/transfers', body(alice, bob, 100), { headers: { 'Idempotency-Key': 'key-anon' } });
    assert.equal(none.status, 401);
    const wrong = await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor('not-a-real-token', 'key-anon') });
    assert.equal(wrong.status, 401);
    assert.deepEqual(counts(db), { transactions: 0, entries: 2, keys: 0 });
  });
});

test('a failure in the middle of a transfer rolls everything back (FR-3.2, NFR-5)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    // The DEBIT entry is written first; the CREDIT entry then fails.
    db.exec("CREATE TRIGGER break_credit BEFORE INSERT ON ledger_entries WHEN NEW.direction = 'CREDIT' AND NEW.wallet_id = " + bob.wallet.id + " BEGIN SELECT RAISE(ABORT, 'broken for this test'); END");
    const before = counts(db);
    const originalError = console.error;
    console.error = () => {}; // the router logs the unexpected error; keep the test output clean
    try {
      const res = await request('POST', '/transfers', body(alice, bob, 300), { headers: headersFor(alice.token, 'key-crash') });
      assert.equal(res.status, 500);
    } finally {
      console.error = originalError;
    }
    assert.deepEqual(counts(db), before);
    assert.equal(balance(db, alice.wallet), 1000);
    assert.equal(balance(db, bob.wallet), 0);
    assertBooksBalance(db);

    // Once the fault is gone, the same key works: nothing half-finished was stored.
    db.exec('DROP TRIGGER break_credit');
    const retry = await request('POST', '/transfers', body(alice, bob, 300), { headers: headersFor(alice.token, 'key-crash') });
    assert.equal(retry.status, 201);
    assertBooksBalance(db);
  });
});

test('a receiver that cannot hold the amount gets LIMIT_EXCEEDED and nothing changes', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    db.prepare('UPDATE wallets SET balance_minor = ? WHERE id = ?').run(Number.MAX_SAFE_INTEGER - 5, bob.wallet.id);
    const res = await request('POST', '/transfers', body(alice, bob, 10), { headers: headersFor(alice.token, 'key-limit') });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'LIMIT_EXCEEDED');
    assert.equal(balance(db, alice.wallet), 1000);
    assert.equal(counts(db).transactions, 0);
  });
});

test('amounts stay exact: 1 minor unit and 999,999,999,999 move without rounding (NFR-12, TQ-6)', async () => {
  await withApp(async ({ db, request }) => {
    const alice = await makeAccount({ db, request }, { email: 'alice@example.com', funding: MAX_AMOUNT_MINOR });
    const bob = await makeAccount({ db, request }, { email: 'bob@example.com' });
    const big = await request('POST', '/transfers', body(alice, bob, 999_999_999_999), { headers: headersFor(alice.token, 'key-big') });
    assert.equal(big.status, 201);
    const tiny = await request('POST', '/transfers', body(alice, bob, 1), { headers: headersFor(alice.token, 'key-tiny') });
    assert.equal(tiny.status, 201);
    assert.equal(balance(db, alice.wallet), 0);
    assert.equal(balance(db, bob.wallet), MAX_AMOUNT_MINOR);
    assertBooksBalance(db);
  });
});

test('two requests with the same key at the same time create exactly one transfer', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const headers = headersFor(alice.token, 'key-double-click');
    const results = await Promise.all(Array.from({ length: 5 }, () => request('POST', '/transfers', body(alice, bob, 200), { headers })));
    for (const res of results) {
      assert.equal(res.status, 201);
      assert.deepEqual(res.body, results[0].body);
    }
    assert.equal(counts(db).transactions, 1);
    assert.equal(balance(db, alice.wallet), 800);
  });
});

test('many transfers in both directions keep every wallet equal to its ledger and the total at zero (NFR-4)', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request }, { aliceFunds: 5000 });
    // A fixed pseudo-random sequence, so a failure can be reproduced.
    let seed = 12345;
    const next = (n) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    let accepted = 0;
    for (let i = 0; i < 40; i += 1) {
      const [from, to] = next(2) === 0 ? [alice, bob] : [bob, alice];
      const res = await request('POST', '/transfers', body(from, to, 1 + next(900)), { headers: headersFor(from.token, `key-seq-${i}`) });
      assert.ok([201, 422].includes(res.status), `status ${res.status}`);
      if (res.status === 201) accepted += 1;
      assert.ok(balance(db, alice.wallet) >= 0 && balance(db, bob.wallet) >= 0);
    }
    assert.ok(accepted > 0);
    assert.equal(counts(db).transactions, accepted);
    assertBooksBalance(db);
  });
});

test('GET /transfers/:id shows a transfer to the sender, the receiver and an administrator only', async () => {
  await withApp(async ({ db, request }) => {
    const { alice, bob } = await aliceAndBob({ db, request });
    const carol = await makeAccount({ db, request }, { email: 'carol@example.com' });
    const admin = await makeAccount({ db, request }, { email: 'root@example.com', role: 'admin' });
    const made = await request('POST', '/transfers', body(alice, bob, 100), { headers: headersFor(alice.token, 'key-get') });
    const path = `/transfers/${made.body.id}`;

    for (const viewer of [alice, bob, admin]) {
      const res = await request('GET', path, undefined, { headers: headersFor(viewer.token) });
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, made.body);
    }
    const stranger = await request('GET', path, undefined, { headers: headersFor(carol.token) });
    assert.equal(stranger.status, 404);
    assert.equal(stranger.body.error.code, 'TRANSFER_NOT_FOUND');
    assert.equal((await request('GET', path)).status, 401);
    assert.equal((await request('GET', '/transfers/99999', undefined, { headers: headersFor(alice.token) })).status, 404);
    assert.equal((await request('GET', '/transfers/abc', undefined, { headers: headersFor(alice.token) })).status, 400);
    // The initial funding transaction is not a transfer.
    const funding = db.prepare("SELECT id FROM transactions WHERE type = 'initial_funding'").get();
    assert.equal((await request('GET', `/transfers/${funding.id}`, undefined, { headers: headersFor(admin.token) })).status, 404);
  });
});
