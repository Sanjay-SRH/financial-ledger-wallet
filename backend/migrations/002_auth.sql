-- Login and roles (FR-7, NFR-9). Also the audit log (FR-7.4) and in-app notifications (FR-7.2).
-- Existing users keep working: they have no password yet, so they cannot log in until
-- registration (FR-6) or an administrator sets one.

-- Only a salted slow hash is stored, never the password (FR-6.2, NFR-8).
ALTER TABLE users ADD COLUMN password_hash TEXT;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));
-- Optional 2FA: when 1, a correct password creates a PENDING login request instead of a session.
ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0 CHECK (two_factor_enabled IN (0, 1));

-- FR-7.1 to FR-7.3. A request starts PENDING and ends APPROVED, DENIED or EXPIRED.
-- poll_token_hash lets only the browser that logged in collect the session.
CREATE TABLE login_requests (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users (id),
  status          TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DENIED', 'EXPIRED')),
  poll_token_hash TEXT NOT NULL,
  session_issued  INTEGER NOT NULL DEFAULT 0 CHECK (session_issued IN (0, 1)),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at      TEXT NOT NULL,
  decided_at      TEXT
);

CREATE INDEX idx_login_requests_user ON login_requests (user_id, status);

-- Only a hash of the session token is stored, so a leaked database hands out no working sessions.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX idx_sessions_user ON sessions (user_id);

-- FR-7.4, FR-9.3, FR-9.5. Append-only, like the ledger. subject is what was attempted
-- (for a failed login: the account number typed), never a password.
CREATE TABLE audit_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  event         TEXT NOT NULL,
  actor_user_id INTEGER REFERENCES users (id),
  subject       TEXT,
  detail        TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_audit_log_event ON audit_log (event, subject, id);

CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only: UPDATE is not allowed');
END;

CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only: DELETE is not allowed');
END;

-- FR-7.2 now, FR-10 later. A notification never contains a password, a hash or a token (FR-10.3).
CREATE TABLE notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users (id),
  kind       TEXT NOT NULL,
  message    TEXT NOT NULL,
  read_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_notifications_user ON notifications (user_id, id);
