import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HttpError } from '../src/http/errors.js';
import {
  MAX_AMOUNT_MINOR,
  parseAmountMinor,
  parseCurrency,
  parseEmail,
  parseId,
  parseLimit,
  parseText,
} from '../src/http/validate.js';

function rejects(fn) {
  assert.throws(fn, (err) => err instanceof HttpError && err.status === 400 && err.code === 'VALIDATION_ERROR');
}

test('parseId accepts positive whole numbers as numbers or digit strings', () => {
  assert.equal(parseId(7), 7);
  assert.equal(parseId('42'), 42);
});

test('parseId rejects malformed ids', () => {
  for (const bad of [0, -1, 1.5, '0', '-3', '1.5', 'abc', '', '01', '1e3', ' 5', null, undefined, {}, [], true, '99999999999999999999']) {
    rejects(() => parseId(bad));
  }
});

test('parseAmountMinor accepts whole numbers from 1 to the maximum', () => {
  assert.equal(parseAmountMinor(1), 1);
  assert.equal(parseAmountMinor(MAX_AMOUNT_MINOR), MAX_AMOUNT_MINOR);
});

test('parseAmountMinor rejects zero, negative, fractional, text and too large amounts', () => {
  for (const bad of [0, -5, 1.5, 0.1 + 0.2, '100', null, undefined, NaN, Infinity, MAX_AMOUNT_MINOR + 1, Number.MAX_SAFE_INTEGER + 1]) {
    rejects(() => parseAmountMinor(bad));
  }
});

test('parseCurrency needs three capital letters', () => {
  assert.equal(parseCurrency({ currency: 'INR' }), 'INR');
  for (const bad of ['inr', 'IN', 'INRR', 'I1R', '', null, 123, undefined]) {
    rejects(() => parseCurrency({ currency: bad }));
  }
});

test('parseEmail trims and lower-cases, and rejects bad addresses', () => {
  assert.equal(parseEmail({ email: '  Aman@Example.COM ' }), 'aman@example.com');
  for (const bad of ['', 'aman', 'aman@', '@example.com', 'a b@example.com', 'a@b', null, 5, undefined]) {
    rejects(() => parseEmail({ email: bad }));
  }
  rejects(() => parseEmail({ email: `${'a'.repeat(250)}@example.com` }));
});

test('parseText trims and enforces the length', () => {
  assert.equal(parseText({ name: '  Bob  ' }, 'name', { max: 10 }), 'Bob');
  rejects(() => parseText({ name: '   ' }, 'name', { max: 10 }));
  rejects(() => parseText({ name: 'x'.repeat(11) }, 'name', { max: 10 }));
  rejects(() => parseText({ name: 5 }, 'name', { max: 10 }));
});

test('parseLimit uses the fallback and checks the range', () => {
  assert.equal(parseLimit(new URLSearchParams(), { fallback: 50, max: 200 }), 50);
  assert.equal(parseLimit(new URLSearchParams('limit=200'), { fallback: 50, max: 200 }), 200);
  for (const bad of ['0', '201', '-1', 'abc', '1.5', '']) {
    rejects(() => parseLimit(new URLSearchParams(`limit=${bad}`), { fallback: 50, max: 200 }));
  }
});
