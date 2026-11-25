import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp, createServer } from '../src/app.js';
import { HttpError } from '../src/http/errors.js';
import { createTestDb } from '../test-support/helpers.js';

// Starts a server on a random free port and returns its base URL and a close function.
async function start(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

// Testing whether the /health endpoint returns a 200 OK status with the expected JSON response.
test('GET /health returns ok', async () => {
  const { url, close } = await start(createServer({ db: createTestDb() }));
  try {
    const res = await fetch(`${url}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  } finally {
    await close();
  }
});

// Testing whether unknown routes return a 404 status with the standard error format.
test('unknown routes return a 404 in the standard error format', async () => {
  const { url, close } = await start(createServer({ db: createTestDb() }));
  try {
    const res = await fetch(`${url}/nope`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.equal(typeof body.error.message, 'string');
  } finally {
    await close();
  }
});

// Testing whether invalid JSON, route parameters,
// and thrown errors are handled correctly and return the standard error format.
test('invalid JSON, route params and thrown errors use the standard error format', async () => {
  const router = createApp({ db: createTestDb() });
  router.add('POST', '/echo/:id', ({ params, body }) => ({ status: 201, body: { id: params.id, body } }));
  router.add('GET', '/boom', () => {
    throw new HttpError(409, 'CONFLICT', 'Example conflict');
  });
  router.add('GET', '/crash', () => {
    throw new Error('secret internal detail');
  });
  const { url, close } = await start(http.createServer((req, res) => router.handle(req, res)));

  // Silence the expected server-side log line for the crash route.
  const originalError = console.error;
  console.error = () => {};
  try{
    const ok = await fetch(`${url}/echo/42`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 100 }),
    });
    assert.equal(ok.status, 201);
    assert.deepEqual(await ok.json(), { id: '42', body: { amount: 100 } });

    const bad = await fetch(`${url}/echo/42`, { method: 'POST', body: '{not json' });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error.code, 'INVALID_JSON');

    const conflict = await fetch(`${url}/boom`);
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json()).error.code, 'CONFLICT');

    const crash = await fetch(`${url}/crash`);
    assert.equal(crash.status, 500);
    const crashBody = await crash.json();
    assert.equal(crashBody.error.code, 'INTERNAL_ERROR');
    assert.ok(!JSON.stringify(crashBody).includes('secret internal detail'));
  }
  finally {
    console.error = originalError;
    await close();
  }
});
