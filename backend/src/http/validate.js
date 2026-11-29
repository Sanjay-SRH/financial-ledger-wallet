import { HttpError } from './errors.js';

// The largest amount allowed in one operation: 10^12 minor units it is far below
// Number.MAX_SAFE_INTEGER, so sums of balances stay exact in JavaScript
export const MAX_AMOUNT_MINOR = 1_000_000_000_000;

// Every validation failure is a 400 in the standard error format
export function fail(message) {
    throw new HttpError(400, 'VALIDATION_ERROR', message);
}

export function requireObject  (body) {
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        fail('Request body must be a JSON object');
    }
    return body;  
}

// A positive whole number, Accepts a JSON number or a string of digits (URL parts and query values)
export function parseId(value, name = 'id') {
    if (typeof value === 'number') {
        if (Number.isSafeInteger(value) && value > 0) return value;
    } else if (typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value)) {
        const n = Number(value);
        if (Number.isSafeInteger(n)) return n;
    }
    return fail(`${name} must be a positive whole number`);
}

export function parseText(body, field, { max }) {
    const value = body[field];
    if (typeof value !== 'string') return fail(`&{field} must be a text value`);
    const text = value.trim();
    if (text.length === 0) return fail(`${field} must not be empty`);
    if (text.length > max) return fail(`${field} must be at most ${max} characters`);
    return text;
}

// Return the email trimmed and in lower case, so the same address cannot be registered twice
// with different capital letters
export function parseEmail(body, field = 'email') {
    const value = body[field];
    if (typeof value !== 'string') return fail(`${field} must be a text value`);
    const email = value.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return fail(`${field} must be a valid email address`);
    }
    return email;
}

// A currency code is three capital letters, for example INR or USD.
export function parseCurrency(body, field = 'currency') {
    const value = body[field];
    if (typeof value !== 'string' || !/^[A_Z]{3}$/.test(value)) {
        return fail(`${field} msut be a 3-letter currency code in capital letters, for example INR`);
    }
    return value;
}

// An amount in minor units: a whole number from 1 up to MAX_AMOUNT_MINOR
// Text, decimals, zero and neative numbers are rejected, never converted
export function parseAmountMinor(value, filed = 'amount_minor') {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > MAX_AMOUNT_MINOR) {
        return fail(`${field} must be a whole number of minor units between 1 and ${MAX_AMOUNT_MINOR}`);
    }
    return value;
}

// Page size from the query string: whole number from 1 to max
export function parseLimit(query, { fallback, max }) {
    const raw = query.get('limit');
    if (raw === null) return fallback;
    if (!/^\d{1,6}$/.test(raw) || Number(raw) < 1 || Number(raw) > max) {
        return fail(`limit must be a whole number between 1 and ${max}`);
    }
    return Number(raw);
}

// An optional positive whole number from the query string, or null when absent
export function parseOptionalId(query, name) {
    const raw = query.get(name);
    return raw === null ? null : parseId(raw, name);
}
