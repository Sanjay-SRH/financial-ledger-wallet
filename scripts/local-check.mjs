// The local-check skill (SK-2): build, run the tests, start the server and call one read-only
// endpoint, then report PASS or FAIL for each step.
// Run from the repo root (after npm ci in backend and frontend):  node scripts/local-check.mjs
// The server uses a temporary database in the system temp folder, never your real one.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const results = [];
const record = (name, passed, detail = '') => {
  results.push({ name, passed });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${detail}` : ''}`);
  return passed;
};

// npm is npm.cmd on Windows, so the command runs through the shell.
function npm(args, cwd) {
  const r = spawnSync(`npm ${args}`, { cwd, shell: true, encoding: 'utf8' });
  const lines = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n');
  return { ok: r.status === 0, tail: lines.slice(-6).join('\n      ') };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForHealth(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const res = await fetch(url);
      if (res.status === 200) return await res.json();
    } catch {
      // the server is not ready yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return null;
}

const build = npm('run build', 'frontend');
record('frontend build', build.ok, build.ok ? '' : build.tail);

const backendTests = npm('test', 'backend');
record('backend tests', backendTests.ok, backendTests.ok ? '' : backendTests.tail);

const frontendTests = npm('test', 'frontend');
record('frontend tests', frontendTests.ok, frontendTests.ok ? '' : frontendTests.tail);

const dir = mkdtempSync(join(tmpdir(), 'local-check-'));
const port = await freePort();
const server = spawn(process.execPath, ['backend/src/server.js'], {
  env: { ...process.env, PORT: String(port), DB_PATH: join(dir, 'check.db') },
  stdio: 'ignore',
});
const health = await waitForHealth(`http://127.0.0.1:${port}/health`, 10000);
record('server starts and GET /health answers ok', health?.status === 'ok', health ? '' : `no answer on port ${port} within 10 seconds`);
server.kill();
await new Promise((r) => setTimeout(r, 300));
rmSync(dir, { recursive: true, force: true });

const failed = results.filter((r) => !r.passed);
console.log(failed.length === 0 ? '\nRESULT: PASS' : `\nRESULT: FAIL (${failed.map((r) => r.name).join(', ')})`);
process.exit(failed.length === 0 ? 0 : 1);
