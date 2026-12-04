import crypto from 'node:crypto';
import { HttpError } from '../http/errors.js';
import { getDummyHash, hashPassword, verifyPassword } from '../auth/password.js';
import { SYSTEM_EMAIL } from './system.js';

export const LOGIN_REQUEST_TTL_MS = 2 * 60 * 1000; // FR-7.3: an unanswered request expires after 2 minutes
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
// NFR-11: rate limit. Within the window, one client address may try one account number 5 times,
// any account numbers 20 times, and an account number may be tried 50 times from all addresses.
// A stranger who only knows an account number therefore cannot lock the owner out from the owner's address.
export const MAX_FAILED_LOGINS = 5;
export const MAX_FAILED_LOGINS_PER_IP = 20;
export const MAX_FAILED_LOGINS_PER_ACCOUNT = 50;
export const FAILED_LOGIN_WINDOW_MS = 10 * 60 * 1000;

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');
// Same format as the database defaults (strftime ...%fZ), so text comparison orders by time.
const isoAt = (ms) => new Date(ms).toISOString();

function sameHash(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Appends one row to the audit log (FR-7.4). Never put a password or a token in detail.
export function writeAudit(db, { event, actorUserId = null, subject = null, detail = null }) {
  db.prepare('INSERT INTO audit_log (event, actor_user_id, subject, detail) VALUES (?, ?, ?, ?)').run(
    event,
    actorUserId,
    subject,
    detail,
  );
}

// Stores a password for a user (as a hash only). Registration (FR-6) and tests use this.
export async function setPassword(db, userId, password) {
  const hash = await hashPassword(password);
  const result = db
    .prepare('UPDATE users SET password_hash = ? WHERE id = ? AND email != ?')
    .run(hash, userId, SYSTEM_EMAIL);
  if (result.changes === 0) throw new HttpError(404, 'USER_NOT_FOUND', 'No user with this id');
}

// Checks the limits and writes this attempt down in the same synchronous step (no await in between),
// so many parallel requests are counted one by one. A refused attempt is not counted again.
// Returns the id of the attempt row, to be removed when the login succeeds.
function reserveLoginAttempt(db, accountNumber, ip) {
  const now = Date.now();
  db.prepare('DELETE FROM login_attempts WHERE created_at < ?').run(isoAt(now - FAILED_LOGIN_WINDOW_MS));
  const count = (where, ...args) => db.prepare(`SELECT COUNT(*) AS n FROM login_attempts WHERE ${where}`).get(...args).n;
  if (
    count('account_number = ? AND ip = ?', accountNumber, ip) >= MAX_FAILED_LOGINS ||
    count('ip = ?', ip) >= MAX_FAILED_LOGINS_PER_IP ||
    count('account_number = ?', accountNumber) >= MAX_FAILED_LOGINS_PER_ACCOUNT
  ) {
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many failed logins. Try again in a few minutes');
  }
  return db
    .prepare('INSERT INTO login_attempts (account_number, ip, created_at) VALUES (?, ?, ?)')
    .run(accountNumber, ip, isoAt(now)).lastInsertRowid;
}

function startSession(db, userId) {
  const token = newToken();
  const expiresAt = isoAt(Date.now() + SESSION_TTL_MS);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(isoAt(Date.now()));
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    sha256(token),
    userId,
    expiresAt,
  );
  return { token, expiresAt };
}

// Marks a PENDING request EXPIRED when its time is up, and audits it (FR-7.3, FR-7.4).
// Call it inside a transaction. Returns the current row.
function expireIfStale(db, id) {
  const row = db.prepare('SELECT * FROM login_requests WHERE id = ?').get(id);
  if (row && row.status === 'PENDING' && row.expires_at <= isoAt(Date.now())) {
    db.prepare("UPDATE login_requests SET status = 'EXPIRED', decided_at = ? WHERE id = ?").run(isoAt(Date.now()), id);
    writeAudit(db, { event: 'LOGIN_EXPIRED', actorUserId: row.user_id, detail: `login request ${id}` });
    return { ...row, status: 'EXPIRED' };
  }
  return row;
}

// Checks account number and password. Returns either a session (2FA off) or a pending
// login request (2FA on, FR-7.1). A wrong account number and a wrong password look the same.
export async function login(db, { accountNumber, password, ip = 'unknown' }) {
  const attemptId = reserveLoginAttempt(db, accountNumber, ip);

  const user = db
    .prepare(
      `SELECT u.id, u.password_hash, u.two_factor_enabled
        FROM wallets w JOIN users u ON u.id = w.user_id
        WHERE w.account_number = ? AND w.kind = 'user'`,
    )
    .get(accountNumber);

  // Always do one hash check, so an unknown account takes as long as a wrong password.
  const ok = await verifyPassword(password, user?.password_hash ?? (await getDummyHash()));
  if (!user || !user.password_hash || !ok) {
    writeAudit(db, {
      event: 'LOGIN_FAILED',
      actorUserId: user?.id ?? null,
      subject: accountNumber,
      detail: 'wrong account number or password',
    });
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Account number or password is incorrect');
  }
  // The password was right, so this attempt does not count against the limit.
  db.prepare('DELETE FROM login_attempts WHERE id = ?').run(attemptId);

  if (!user.two_factor_enabled) {
    const session = db.transaction(() => startSession(db, user.id)).immediate();
    return { kind: 'session', userId: user.id, token: session.token, expiresAt: session.expiresAt };
  }

  const pollToken = newToken();
  // Both times come from the same clock reading, so the request lasts exactly 2 minutes.
  const now = Date.now();
  const createdAt = isoAt(now);
  const expiresAt = isoAt(now + LOGIN_REQUEST_TTL_MS);
  const id = db
    .transaction(() => {
      const requestId = db
        .prepare('INSERT INTO login_requests (user_id, poll_token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .run(user.id, sha256(pollToken), createdAt, expiresAt).lastInsertRowid;
      // The text holds no secret (FR-10.3). The user approves from a session that is already open.
      db.prepare('INSERT INTO notifications (user_id, kind, message) VALUES (?, ?, ?)').run(
        user.id,
        'LOGIN_REQUEST',
        `A login to your account is waiting for your approval (request ${requestId}). It expires in 2 minutes.`,
      );
      return requestId;
    })
    .immediate();
  return { kind: 'pending', loginRequestId: Number(id), pollToken, expiresAt };
}

// The browser that logged in asks "was it approved?" with the poll token it was given.
// When the request is APPROVED the session is handed out once, to that browser only.
export function pollLoginRequest(db, id, pollToken) {
  const result = db
    .transaction(() => {
      const row = expireIfStale(db, id);
      if (!row || !sameHash(row.poll_token_hash, sha256(pollToken))) return null;
      if (row.status !== 'APPROVED' || row.session_issued) return { status: row.status, expiresAt: row.expires_at };
      db.prepare('UPDATE login_requests SET session_issued = 1 WHERE id = ?').run(id);
      const session = startSession(db, row.user_id);
      return { status: 'APPROVED', token: session.token, sessionExpiresAt: session.expiresAt };
    })
    .immediate();
  if (!result) throw new HttpError(404, 'LOGIN_REQUEST_NOT_FOUND', 'No login request with this id and token');
  return result;
}

// The user's own pending requests (what the in-app notification points at).
export function listPendingLoginRequests(db, userId) {
  return db
    .transaction(() => {
      const ids = db.prepare("SELECT id FROM login_requests WHERE user_id = ? AND status = 'PENDING'").all(userId);
      for (const { id } of ids) expireIfStale(db, id);
      return db
        .prepare(
          "SELECT id, status, created_at, expires_at FROM login_requests WHERE user_id = ? AND status = 'PENDING' ORDER BY id",
        )
        .all(userId);
    })
    .immediate();
}
// Every pending login request of every user, for the administrator (FR-9.2).
export function listAllPendingLoginRequests(db){
  return db
    .transaction(() => {
      const ids = db.prepare("SELECT id FROM login_requests WHERE status = 'PENDING'").all();
      for(const {id} of ids) expireIfStale(db, id);
      return db
        .prepare(
          `SELECT lr.id, lr.user_id, u.email AS user_email, lr.status, lr.created_at, lr.expires_at
            FROM login_requests lr JOIN users u ON u.id = lr.user_id
            WHERE lr.status = 'PENDING' ORDER BY lr.id`
        )
        .all();
    })
    .immediate();
}
// Approve or deny a request. Only the owner may decide, and only while it is PENDING.
export function decideLoginRequest(db, { userId, id, approve, adminId = null}) {
  return db
    .transaction(() => {
      const row = expireIfStale(db, id);
      // Someone else's request looks the same as one that does not exist.
      if (!row || (adminId === null && row.user_id !== userId)) {
        throw new HttpError(404, 'LOGIN_REQUEST_NOT_FOUND', 'No login request with this id');
      }
      if (row.status !== 'PENDING') {
        throw new HttpError(409, 'LOGIN_REQUEST_CLOSED', `This login request is already ${row.status}`);
      }
      const status = approve ? 'APPROVED' : 'DENIED';
      db.prepare('UPDATE login_requests SET status = ?, decided_at = ? WHERE id = ?').run(status, isoAt(Date.now()), id);
      if(adminId !== null){
        writeAudit(db, {
          event: approve ? 'ADMIN_LOGIN_APPROVED' : 'ADMIN_LOGIN_DENIED',
          actorUserId: adminId,
          subject: `login request ${id}`,
          detail: `user ${row.user_id}`
        });
      }
      else if (!approve) writeAudit(db, { event: 'LOGIN_DENIED', actorUserId: userId, detail: `login request ${id}` });
      return { id, status };
    })
    .immediate();
}

// Finds the user for a session token (the "Authorization: Bearer <token>" header).
export function authenticate(db, token) {
  if (!token) throw new HttpError(401, 'UNAUTHENTICATED', 'Log in first');
  const user = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.two_factor_enabled
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(sha256(token), isoAt(Date.now()));
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Your session is missing or has expired');
  return { ...user, two_factor_enabled: user.two_factor_enabled === 1 };
}

export function logout(db, token) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

export function setTwoFactor(db, userId, enabled) {
  db.prepare('UPDATE users SET two_factor_enabled = ? WHERE id = ?').run(enabled ? 1 : 0, userId);
}
