import { fail } from './validate.js';

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;

// A new password is used exactly as typed (no trimming), only length is checked here;
// the length limits follow the OWASP advice to allow long passphrases

export function parseNewPassword(body, field = 'password') {
    const value = body[field];
    if (typeof value !== 'string') return fail(`${field} must be a text value`);
    if (value.length < MIN_PASSWORD_LENGTH) return fail(`${field} must be at least ${MIN_PASSWORD_LENGTH} characters`);
    if (value.length > MAX_PASSWORD_LENGTH) return fail(`${field} must be at most ${MAX_PASSWORD_LENGTH} characters`);
    return value;
}

// A mobile number: 10 to 15 digits, an optional leading +, and the first digit is not 0,
// spaces, dashes and brackets are allowed when typing and removed before storing, so 
// "98765 43210" and "98765-43210" are the same number

export function parseMobile(body, field = 'mobile') {
    const value = body[field];
    if (typeof value !== 'string') return fail(`${field} must be a text value`);
    const mobile = value.replace(/[\s\-()]/g, '');
    if (!/^\+?[1-9]\d{9,14}$/.test(mobile)) {
        return fail(`${field} must be a valid number with 10 to 15 digits`);
    }
    return canonicalMobile(mobile);
}

export function canonicalMobile(mobile) {
    const digits = mobile.replace(/\D/g, '');
    return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
}

export function mobileSpellings(canonical) {
    return canonical.length === 10 ? [canonical, `91${canonical}`] : [canonical];
}
