import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/auth/password.js';

test('a hash is not the password and names its algorithm and settings', async () => {
  const hash = await hashPassword('correct horse battery');
  assert.ok(!hash.includes('correct horse battery'));
  const parts = hash.split('$');
  assert.equal(parts.length, 6);
  assert.equal(parts[0], 'scrypt');
});

test('two hashes of the same password differ because each has its own salt', async () => {
  const a = await hashPassword('same-password-1');
  const b = await hashPassword('same-password-1');
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('same-password-1', a), true);
  assert.equal(await verifyPassword('same-password-1', b), true);
});

test('a wrong password is rejected', async () => {
  const hash = await hashPassword('right-password-1');
  assert.equal(await verifyPassword('wrong-password-1', hash), false);
  assert.equal(await verifyPassword('', hash), false);
});

test('a missing or malformed stored hash never verifies and never throws', async () => {
  for (const stored of [null, undefined, '', 'plain-text', 'scrypt$1$2$3', 'bcrypt$a$b$c$d$e', 'scrypt$x$8$1$AAAA$AAAA']) {
    assert.equal(await verifyPassword('anything', stored), false);
  }
});
