import crypto from 'node:crypto';
import { insertUser } from "./helpers.js";
import { createWallet } from "../src/services/wallets.js";
import { setPassword } from "../src/services/auth.js";

export const TEST_PASSWORD = 'correct horse battery';

//A user with one wallet, who is already logged in.
//app comes from startApp(). returns { userId, token, wallet}, where token is the session token.

export async function makeAccount(app, { email, currency = 'INR', funding = null, role = 'user' }) {
    const userId = insertUser(app.db, email, email.split('@')[0]);
    const wallet = createWallet(app.db, { userId, currency, fundingMinor: funding});
    await setPassword(app.db, userId, TEST_PASSWORD);
    if(role !== 'user') app.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);
    const res = await app.request('POST', '/auth/login', {
        account_number: wallet.account_number,
        password: TEST_PASSWORD,
    });
    return { userId, token: res.body.session_token, wallet };
}

// request headers for a logged-in user, with an optional Idempotency-key.
export function headersFor(token, idempotencyKey) {
    const headers = { Authorization: `Bearer ${token}` };
    if (idempotencyKey !== undefined) headers['Idempotency-key'] = idempotencyKey;
    return headers;
}

// A logged-in administrator who owns no wallet, so tests of users and wallets keep their counts,
// The session is written straight into the database (only its SHA-256 hash is stored, as in production).
// Returns { admin: { userId, token }, request }, where request(method, path, body, options) sends
// every call with the administrator's Authorization header
export function adminRequest(app) {
    const userId = insertUser(app.db, 'test-admin@example.com', 'Test Admin');
    app.db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(userId);
    const token = crypto.randomBytes(32).toString('base64url');
    app.db
        .prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .run(crypto.createHash('sha256').update(token).digest('hex'), userId, new Date(Date.now() + 60 * 60 * 1000).toISOString());
    const request = (method, path, body, options = {}) =>
    app.request(method, path, body, { ...options, headers: { ...headersFor(token), ...options.headers } });
    return { admin: { userId, token }, request };
}
