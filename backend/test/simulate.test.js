import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../test-support/http.js';
import { TEST_PASSWORD, makeAccount } from '../test-support/accounts.js';
import { runSimulation } from '../scripts/simulate-transfer.js';

// The simulate-transfer skill (SK-1) runs against the real API and every one of its checks passes.
test('simulate-transfer passes against a healthy server', async () => {
  const app = await startApp();
  try {
    const admin = await makeAccount(app, { email: 'sim-admin@example.com', role: 'admin' });
    const result = await runSimulation({
      baseUrl: app.url,
      adminAccount: admin.wallet.account_number,
      adminPassword: TEST_PASSWORD,
    });
    const failed = result.checks.filter((c) => !c.passed).map((c) => c.name);
    assert.deepEqual(failed, []);
    assert.equal(result.ok, true);
    assert.equal(result.balances.after.a + result.balances.after.b, 100000);
  } finally {
    await app.close();
  }
});

test('simulate-transfer stops with a clear error when the administrator password is wrong', async () => {
  const app = await startApp();
  try {
    const admin = await makeAccount(app, { email: 'sim-admin@example.com', role: 'admin' });
    await assert.rejects(
      runSimulation({ baseUrl: app.url, adminAccount: admin.wallet.account_number, adminPassword: 'wrong password' }),
      /login failed/,
    );
  } finally {
    await app.close();
  }
});
