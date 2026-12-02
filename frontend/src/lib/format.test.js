import { describe, expect, it } from 'vitest';
import { formatDate, signedAmount, statusLabel, typeLabel } from './format.js';

describe('signedAmount', () => {
  it('shows money received with + and money sent with -', () => {
    expect(signedAmount('CREDIT', 12550, 'INR')).toBe('+125.50');
    expect(signedAmount('DEBIT', 12550, 'INR')).toBe('-125.50');
    expect(signedAmount('DEBIT', 500, 'JPY')).toBe('-500');
  });
});

describe('labels and dates', () => {
  it('turns codes into words and keeps unknown ones', () => {
    expect(typeLabel('initial_funding')).toBe('Funding');
    expect(typeLabel('other')).toBe('other');
    expect(statusLabel('REVERSED')).toBe('Reversed');
  });

  it('formats a date and does not crash on a bad one', () => {
    expect(formatDate('2026-12-01T10:15:00.000Z')).not.toBe('2026-12-01T10:15:00.000Z');
    expect(formatDate('not a date')).toBe('not a date');
  });
});
