import { describe, it, expect } from 'vitest';
import { formatMinor, parseToMinor } from './money.js';

describe('formatMinor', () => {
  it('formats two-decimal currencies', () => {
    expect(formatMinor(12345, 'USD')).toBe('123.45');
    expect(formatMinor(5, 'INR')).toBe('0.05');
    expect(formatMinor(0, 'INR')).toBe('0.00');
  });

  it('formats zero- and three-decimal currencies', () => {
    expect(formatMinor(500, 'JPY')).toBe('500');
    expect(formatMinor(1234, 'KWD')).toBe('1.234');
  });

  it('keeps the sign', () => {
    expect(formatMinor(-250, 'USD')).toBe('-2.50');
  });

  it('rejects amounts that are not safe integers', () => {
    expect(() => formatMinor(1.5, 'USD')).toThrow(TypeError);
    expect(() => formatMinor(Number.MAX_SAFE_INTEGER + 1, 'USD')).toThrow(TypeError);
    expect(() => formatMinor(NaN, 'USD')).toThrow(TypeError);
  });
});

describe('parseToMinor', () => {
  it('turns text into integer minor units', () => {
    expect(parseToMinor('123.45', 'USD')).toBe(12345);
    expect(parseToMinor('0.1', 'USD')).toBe(10);
    expect(parseToMinor('7', 'INR')).toBe(700);
    expect(parseToMinor('500', 'JPY')).toBe(500);
    expect(parseToMinor('1.234', 'KWD')).toBe(1234);
  });

  it('has no floating-point rounding errors (TQ-6)', () => {
    // 0.1 + 0.2 is 0.30000000000000004 as floats, but exactly 30 here.
    expect(parseToMinor('0.10', 'USD') + parseToMinor('0.20', 'USD')).toBe(30);
    expect(parseToMinor('19.99', 'USD')).toBe(1999);
    expect(parseToMinor('1.15', 'USD')).toBe(115);
  });

  it('round-trips with formatMinor', () => {
    for (const text of ['0.01', '1.00', '99.99', '1000000.50']) {
      expect(formatMinor(parseToMinor(text, 'USD'), 'USD')).toBe(text);
    }
  });

  it('rejects invalid amounts', () => {
    for (const bad of ['', 'abc', '-5', '0', '0.00', '1.234', '1,5', '1e3', ' ', '1.']) {
      expect(() => parseToMinor(bad, 'USD'), bad).toThrow(RangeError);
    }
    expect(() => parseToMinor('1.5', 'JPY')).toThrow(RangeError);
  });

  it('rejects amounts above the safe integer limit', () => {
    expect(() => parseToMinor('90071992547409.92', 'USD')).toThrow(RangeError);
  });
});
