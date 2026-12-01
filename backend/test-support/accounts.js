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