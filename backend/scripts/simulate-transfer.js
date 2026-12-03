// The simulate-transfer skill (SK-1): a manual check of the money rules against a RUNNING server.
//   API_URL=http://localhost:3000 ADMIN_ACCOUNT=<admin account number> ADMIN_PASSWORD=... npm run simulate-transfer
// It makes two new test users, funds one, sends money with an Idempotency-Key, repeats the same
// request, fires two transfers at the same time, runs the reconciliation and prints the balances.
// The test users stay in the database (the ledger cannot be erased), so use a test database.
// Passwords come from the environment or are random, and are never printed.
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const MAJOR = 100; // 100 minor units are 1.00

const money = (minor) => `${Math.trunc(minor / MAJOR)}.${String(Math.abs(minor % MAJOR)).padStart(2, '0')}`;

// Runs the whole check. Returns { ok, checks, balances }. log(line) prints progress.
export async function runSimulation({ baseUrl, adminAccount, adminPassword, log = () => {} }) {
  const checks = [];
  const check = (name, passed, detail = '') => {
    checks.push({ name, passed: Boolean(passed), detail });
    log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`);
  };

  async function call(method, path, { token, key, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, body: json };
  }

  const login = async (account, password) => {
    const res = await call('POST', '/auth/login', { body: { account_number: account, password } });
    if (res.status !== 200) throw new Error(`login failed with status ${res.status} (is 2FA on for this account?)`);
    return res.body.session_token;
  };

  const run = crypto.randomBytes(4).toString('hex');
  const password = crypto.randomBytes(12).toString('base64url');
  const register = async (label) => {
    const res = await call('POST', '/auth/register', {
      body: { name: `Sim ${label}`, email: `sim-${label}-${run}@example.com`, mobile: `9${String(crypto.randomInt(0, 1e9)).padStart(9, '0')}`, password },
    });
    if (res.status !== 201) throw new Error(`could not register test user ${label}: status ${res.status}`);
    return res.body.wallet;
  };

  const adminToken = await login(adminAccount, adminPassword);
  const a = await register('a');
  const b = await register('b');
  check('two test wallets created', a.account_number !== b.account_number, `${a.account_number} and ${b.account_number}`);

  const funded = await call('POST', `/admin/wallets/${a.id}/fund`, { token: adminToken, body: { amount_minor: 100000 } });
  check('administrator funded wallet A with 1000.00', funded.status === 201);

  const tokenA = await login(a.account_number, password);
  const tokenB = await login(b.account_number, password);
  const balance = async (wallet, token) => (await call('GET', `/me/wallets/${wallet.id}`, { token })).body.balance_minor;
  const before = { a: await balance(a, tokenA), b: await balance(b, tokenB) };
  check('balances before: A 1000.00, B 0.00', before.a === 100000 && before.b === 0, `A ${money(before.a)}, B ${money(before.b)}`);

  const pay = (key, amount) =>
    call('POST', '/transfers', {
      token: tokenA,
      key,
      body: { from_account_number: a.account_number, to_account_number: b.account_number, amount_minor: amount },
    });

  const key = crypto.randomUUID();
  const first = await pay(key, 10000);
  check('transfer of 100.00 with an Idempotency-Key succeeded', first.status === 201);
  const repeat = await pay(key, 10000);
  check(
    'the same key and body gave back the same transfer',
    repeat.body?.id === first.body?.id,
    `transfer ${first.body?.id}`,
  );
  check('the repeat did not move money twice', (await balance(a, tokenA)) === 90000);
  const changed = await pay(key, 20000);
  check('the same key with another amount was refused', changed.status >= 400 && changed.status < 500, `status ${changed.status}`);

  // 900.00 is left. Two transfers of 600.00 together need 1200.00, so exactly one may succeed.
  const [r1, r2] = await Promise.all([pay(crypto.randomUUID(), 60000), pay(crypto.randomUUID(), 60000)]);
  const wins = [r1, r2].filter((r) => r.status === 201).length;
  check('of two concurrent transfers of 600.00 exactly one succeeded', wins === 1, `statuses ${r1.status} and ${r2.status}`);

  const after = { a: await balance(a, tokenA), b: await balance(b, tokenB) };
  check('no money was created or lost', after.a + after.b === 100000, `A ${money(after.a)} + B ${money(after.b)} = ${money(after.a + after.b)}`);
  check('neither balance is negative', after.a >= 0 && after.b >= 0);

  const rec = await call('GET', '/admin/reconcile', { token: adminToken });
  check('reconciliation reports PASS', rec.status === 200 && rec.body?.status === 'PASS', `status ${rec.body?.status}`);

  return { ok: checks.every((c) => c.passed), checks, balances: { before, after } };
}

// Only when the file is started directly, not when a test imports it.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  if (!env.ADMIN_ACCOUNT || !env.ADMIN_PASSWORD) {
    console.error('Set ADMIN_ACCOUNT (the administrator account number) and ADMIN_PASSWORD first.');
    process.exit(2);
  }
  try {
    const result = await runSimulation({
      baseUrl: env.API_URL ?? 'http://localhost:3000',
      adminAccount: env.ADMIN_ACCOUNT,
      adminPassword: env.ADMIN_PASSWORD,
      log: console.log,
    });
    const { before, after } = result.balances;
    console.log(`\nSummary: A ${money(before.a)} -> ${money(after.a)}, B ${money(before.b)} -> ${money(after.b)}`);
    console.log(result.ok ? 'RESULT: PASS' : 'RESULT: FAIL');
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.error(`RESULT: FAIL, the simulation could not finish: ${err.message}`);
    process.exit(1);
  }
}
