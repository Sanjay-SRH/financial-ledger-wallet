import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startApp } from '../test-support/http.js';
import { adminRequest } from '../test-support/accounts.js';
import { openDatabase } from '../src/db/connection.js';
import { parseMobile, parseNewPassword } from '../src/http/account-input.js';

const PASSWORD = 'correct horse battery';
const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function withApp(fn) {
  const app = await startApp();
  try {
    await fn(app);
  } finally {
    await app.close();
  }
}

function form(extra = {}) {
  return { name: '  Alice  ', email: 'Alice@Example.com', mobile: '98765 43210', password: PASSWORD, ...extra };
}

test('registration creates the user and a wallet and shows the account number (FR-6.1)', async () => {
  await withApp(async ({ request }) => {
    const res = await request('POST', '/auth/register', form());
    assert.equal(res.status, 201);
    assert.equal(res.body.user.name, 'Alice');
    assert.equal(res.body.user.email, 'alice@example.com');
    assert.equal(res.body.user.mobile, '9876543210');
    assert.equal(res.body.user.role, 'user');
    assert.equal(res.body.wallet.currency, 'INR');
    assert.equal(res.body.wallet.balance_minor, 0);
    assert.match(res.body.wallet.account_number, /^[1-9]\d{11}$/);
    assert.equal(res.body.acknowledgement.account_number, res.body.wallet.account_number);
    assert.ok(res.body.acknowledgement.message.includes(res.body.wallet.account_number));
  });
});

test('a registered user can log in with the account number and password', async () => {
  await withApp(async ({ request }) => {
    const reg = await request('POST', '/auth/register', form());
    const login = await request('POST', '/auth/login', {
      account_number: reg.body.wallet.account_number,
      password: PASSWORD,
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.email, 'alice@example.com');
  });
});

test('the password is stored only as a hash and never returned (FR-6.2)', async () => {
  await withApp(async ({ request, db }) => {
    const res = await request('POST', '/auth/register', form());
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(res.body.user.id);
    assert.ok(row.password_hash.startsWith('scrypt$'));
    assert.ok(!row.password_hash.includes(PASSWORD));
    const text = JSON.stringify(res.body);
    assert.ok(!text.includes(PASSWORD));
    assert.ok(!text.includes('scrypt$'));
    assert.ok(!text.includes('password'));
  });
});

test('two users with the same password get different hashes', async () => {
  await withApp(async ({ request, db }) => {
    await request('POST', '/auth/register', form());
    await request('POST', '/auth/register', form({ email: 'bob@example.com', mobile: '9123456789' }));
    const hashes = db.prepare('SELECT password_hash FROM users').all().map((r) => r.password_hash);
    assert.equal(hashes.length, 2);
    assert.notEqual(hashes[0], hashes[1]);
  });
});

test('a duplicate email is rejected, ignoring capital letters (FR-6.3)', async () => {
  await withApp(async ({ request, db }) => {
    await request('POST', '/auth/register', form());
    const res = await request('POST', '/auth/register', form({ email: 'ALICE@example.com', mobile: '9123456789' }));
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_TAKEN');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
  });
});

test('a duplicate mobile number is rejected, however it is typed (FR-6.3)', async () => {
  await withApp(async ({ request, db }) => {
    await request('POST', '/auth/register', form());
    const res = await request('POST', '/auth/register', form({ email: 'bob@example.com', mobile: '98765-43210' }));
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'MOBILE_TAKEN');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
  });
});

test('the reserved system email cannot be registered', async () => {
  await withApp(async ({ request }) => {
    const res = await request('POST', '/auth/register', form({ email: 'system@ledger.internal' }));
    assert.equal(res.status, 409);
  });
});

test('two registrations with the same email at the same time give one 201 and one 409', async () => {
  await withApp(async ({ request, db }) => {
    const results = await Promise.all([
      request('POST', '/auth/register', form({ mobile: '9111111111' })),
      request('POST', '/auth/register', form({ mobile: '9222222222' })),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallets').get().n, 1);
  });
});

test('invalid input is rejected with VALIDATION_ERROR and stores nothing (FR-6.3)', async () => {
  await withApp(async ({ request, db }) => {
    const bad = [
      {},
      form({ name: '' }),
      form({ name: 'x'.repeat(101) }),
      form({ email: 'not-an-email' }),
      form({ mobile: '12345' }),
      form({ mobile: 'abcdefghij' }),
      form({ mobile: '0987654321' }),
      form({ mobile: 9876543210 }),
      form({ password: 'short' }),
      form({ password: 'x'.repeat(129) }),
      form({ password: 12345678 }),
      form({ currency: 'inr' }),
      form({ currency: 'RUPEES' }),
    ];
    for (const body of bad) {
      const res = await request('POST', '/auth/register', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    }
    const notObject = await request('POST', '/auth/register', undefined, { rawBody: '[1,2]' });
    assert.equal(notObject.status, 400);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallets').get().n, 0);
  });
});

test('nobody can register as an administrator or turn on 2FA through the form', async () => {
  await withApp(async ({ request, db }) => {
    const res = await request('POST', '/auth/register', form({ role: 'admin', two_factor_enabled: 1, password_hash: 'x' }));
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'user');
    const row = db.prepare('SELECT role, two_factor_enabled, password_hash FROM users').get();
    assert.equal(row.role, 'user');
    assert.equal(row.two_factor_enabled, 0);
    assert.ok(row.password_hash.startsWith('scrypt$'));
  });
});

test('registration can choose the currency of the first wallet', async () => {
  await withApp(async ({ request }) => {
    const res = await request('POST', '/auth/register', form({ currency: 'USD' }));
    assert.equal(res.status, 201);
    assert.equal(res.body.wallet.currency, 'USD');
  });
});

test('if the wallet cannot be created, no user is left behind', async () => {
  await withApp(async ({ request, db }) => {
    db.exec("CREATE TRIGGER block_wallets BEFORE INSERT ON wallets BEGIN SELECT RAISE(ABORT, 'blocked for this test'); END");
    const originalError = console.error;
    console.error = () => {}; // the router logs the unexpected error; keep the test output clean
    try {
      const res = await request('POST', '/auth/register', form());
      assert.equal(res.status, 500);
    } finally {
      console.error = originalError;
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);
  });
});

test('a registered user does not appear as the system user and keeps one wallet per currency', async () => {
  await withApp(async (app) => {
    const reg = await app.request('POST', '/auth/register', form());
    const { request } = adminRequest(app);
    const wallets = await request('GET', `/wallets?user_id=${reg.body.user.id}`);
    assert.equal(wallets.body.wallets.length, 1);
    const users = await request('GET', '/users');
    assert.deepEqual(Object.keys(users.body.users[0]).sort(), ['created_at', 'email', 'id', 'name']);
  });
});

test('parseMobile removes spaces, dashes and brackets and checks the length', () => {
  assert.equal(parseMobile({ mobile: '(987) 654 3210' }), '9876543210');
  // one stored form: digits only, and an Indian +91 prefix is dropped (FR-6.3)
  for (const spelling of ['+91 98765-43210', '+919876543210', '919876543210', '9876543210', '98765 43210']) {
    assert.equal(parseMobile({ mobile: spelling }), '9876543210', spelling);
  }
  assert.equal(parseMobile({ mobile: '+1 415 555 2671' }), '14155552671');
  for (const mobile of ['', '123456789', '1'.repeat(16), '+0123456789', '98765x3210']) {
    assert.throws(() => parseMobile({ mobile }), (e) => e.status === 400, mobile);
  }
});

test('parseNewPassword keeps the password exactly as typed and checks the length', () => {
  assert.equal(parseNewPassword({ password: '  spaces kept  ' }), '  spaces kept  ');
  assert.equal(parseNewPassword({ password: 'x'.repeat(8) }), 'x'.repeat(8));
  assert.throws(() => parseNewPassword({ password: 'x'.repeat(7) }), (e) => e.status === 400);
  assert.throws(() => parseNewPassword({}), (e) => e.status === 400);
});

// The create-admin script, run as a real command against a temporary database file.
function runCreateAdmin(env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-admin-'));
  const dbPath = path.join(dir, 'ledger.db');
  const result = spawnSync(process.execPath, ['scripts/create-admin.js'], {
    cwd: backendRoot,
    env: { ...process.env, DB_PATH: dbPath, ...env },
    encoding: 'utf8',
  });
  return { dir, dbPath, result };
}

const ADMIN_ENV = {
  ADMIN_NAME: 'Root Admin',
  ADMIN_EMAIL: 'Root@Example.com',
  ADMIN_MOBILE: '9000000001',
  ADMIN_PASSWORD: PASSWORD,
};

test('create-admin makes an administrator who can log in, and never prints the password', async () => {
  const { dir, dbPath, result } = runCreateAdmin(ADMIN_ENV);
  try {
    assert.equal(result.status, 0, result.stderr);
    assert.ok(!result.stdout.includes(PASSWORD) && !result.stderr.includes(PASSWORD));
    const account = /Account number: (\d{12})/.exec(result.stdout)?.[1];
    assert.ok(account, result.stdout);

    const db = openDatabase(dbPath);
    const app = await startApp(db);
    try {
      const login = await app.request('POST', '/auth/login', { account_number: account, password: PASSWORD });
      assert.equal(login.status, 200);
      assert.equal(login.body.user.email, 'root@example.com');
      assert.equal(login.body.user.role, 'admin');
    } finally {
      await app.close();
      db.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('create-admin fails with a clear message when the password is missing', () => {
  const { dir, result } = runCreateAdmin({ ...ADMIN_ENV, ADMIN_PASSWORD: '' });
  try {
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Could not create the administrator/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('npm run create-admin is defined', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(backendRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['create-admin'], 'node scripts/create-admin.js');
});
