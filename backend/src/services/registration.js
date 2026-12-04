import { HttpError } from '../http/errors.js';
import { hashPassword } from '../auth/password.js';
import { SYSTEM_EMAIL } from './system.js';
import { createWallet } from './wallets.js';
import { mobileSpellings } from '../http/account-input.js';

// Creates a user and their first wallet in one transaction (FR-6.1), the password is
// stored only as a hash (FR-6.2), email and mobile must be new (FR-6.3),
// role is never read from a request: only trusted code (the create-admin script) passes 'admin',
// returns { user, wallet }, the hash is never part of the result,

export async function registerUser(db, { name, email, mobile, password, currency = 'INR', role = 'user' }) {
  // Hashing is slow on purpose, so it happens before the database transaction starts
  const passwordHash = await hashPassword(password);

  const register = db.transaction(() => {
    if (email === SYSTEM_EMAIL || db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'EMAIL_TAKEN', 'A user with this email already exists');
    }
    const spellings = mobileSpellings(mobile);
    const marks = spellings.map(() => '?').join(', ');
    // REPLACE removes a + that older rows may contain, so "+919876543210" is found as well
    if (db.prepare(`SELECT 1 FROM users WHERE REPLACE(mobile, '+', '') IN (${marks})`).get(...spellings)) {
      throw new HttpError(409, 'MOBILE_TAKEN', 'A user with this mobile number already exists');
    }
    const userId = db
      .prepare('INSERT INTO users (name, email, mobile, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(name, email, mobile, passwordHash, role).lastInsertRowid;

    // createWallet runs inside this transaction, so a failure there leaves no user behind
    const wallet = createWallet(db, { userId, currency });
    const user = db.prepare('SELECT id, name, email, mobile, role, created_at FROM users WHERE id = ?').get(userId);
    return { user, wallet };
  });
  
  // BEGIN IMMEDIATE takes the write lock first, so the duplicate checks and the inserts are one step (ADR-0002)
  return register.immediate();
}
