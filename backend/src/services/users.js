import { HttpError } from '../http/errors.js';
import { SYSTEM_EMAIL } from './system.js';

const USER_COLUMNS = 'id, name, email, created_at';

// Returns the user, or null. The system user is never returned.
export function getUser(db, id) {
  return db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ? AND email != ?`).get(id, SYSTEM_EMAIL) ?? null;
}

export function listUsers(db, { limit }) {
  return db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email != ? ORDER BY id LIMIT ?`).all(SYSTEM_EMAIL, limit);
}

// The email is already trimmed and lower case (see parseEmail).
export function createUser(db, { name, email }) {
  const create = db.transaction(() => {
    const taken = email === SYSTEM_EMAIL || db.prepare('SELECT 1 FROM users WHERE email = ?').get(email);
    if (taken) throw new HttpError(409, 'EMAIL_TAKEN', 'A user with this email already exists');
    const id = db.prepare('INSERT INTO users (name, email) VALUES (?, ?)').run(name, email).lastInsertRowid;
    return getUser(db, id);
  });
  // BEGIN IMMEDIATE takes the write lock first, so the check and the insert are one step (ADR-0002).
  return create.immediate();
}
