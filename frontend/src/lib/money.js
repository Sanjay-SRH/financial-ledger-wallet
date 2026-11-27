// Store money as integer minor units to avoid floating-point errors.
// These functions convert between user-entered amounts and minor units.

// Number of decimal places for currencies that differ from the default of 2.
const DECIMALS = { JPY: 0, KRW: 0, KWD: 3, BHD: 3 };

export function decimalsFor(currency) {
  return DECIMALS[currency] ?? 2;
}

// Converts minor units into a decimal amount.
export function formatMinor(minor, currency) {
  if (!Number.isSafeInteger(minor)) throw new TypeError('amount must be an integer number of minor units');
  const d = decimalsFor(currency);
  const sign = minor < 0 ? '-' : '';
  const digits = String(Math.abs(minor)).padStart(d + 1, '0');
  if (d === 0) return `${sign}${digits}`;
  return `${sign}${digits.slice(0, -d)}.${digits.slice(-d)}`;
}

// Converts a user-entered amount into minor units without floating-point calculations.
// Accepts only positive amounts with the allowed number of decimal places.
export function parseToMinor(text, currency) {
  const d = decimalsFor(currency);
  const pattern = d === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${d}})?$`);
  const value = String(text).trim();
  if (!pattern.test(value)) throw new RangeError('invalid amount');

  const [whole, fraction = ''] = value.split('.');
  const minor = Number(whole + fraction.padEnd(d, '0'));
  if (!Number.isSafeInteger(minor) || minor <= 0) throw new RangeError('amount must be a positive safe integer');
  return minor;
}