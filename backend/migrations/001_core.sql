-- Core schema: users, wallets, transactions, ledger entries, idempotency keys.
-- All money is stored as INTEGER minor units (paise or cents). Never floats.

CREATE TABLE users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  email      TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- One wallet per user and currency.
-- kind 'system' wallets (for example the funding wallet) may go negative;
-- kind 'user' wallets can never go below zero.
CREATE TABLE wallets (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users (id),
  account_number TEXT NOT NULL UNIQUE,
  currency       TEXT NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  kind           TEXT NOT NULL DEFAULT 'user' CHECK (kind IN ('user', 'system')),
  balance_minor  INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, currency),
  CHECK (kind = 'system' OR balance_minor >= 0)
);

-- One row per money movement. A reversal points at the transaction it reverses,
-- and a transaction can be reversed at most once (UNIQUE on reverses_id).
CREATE TABLE transactions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT NOT NULL CHECK (type IN ('transfer', 'reversal', 'initial_funding')),
  reverses_id INTEGER UNIQUE REFERENCES transactions (id),
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((type = 'reversal') = (reverses_id IS NOT NULL))
);

-- The double-entry ledger. Append-only (see the triggers below).
CREATE TABLE ledger_entries (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES transactions (id),
  wallet_id      INTEGER NOT NULL REFERENCES wallets (id),
  direction      TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount_minor   INTEGER NOT NULL CHECK (amount_minor > 0),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_ledger_entries_wallet      ON ledger_entries (wallet_id, id);
CREATE INDEX idx_ledger_entries_transaction ON ledger_entries (transaction_id);

-- Remembers the result of each transfer request so a retry returns the same result.
CREATE TABLE idempotency_keys (
  key           TEXT PRIMARY KEY,
  request_hash  TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  response_code INTEGER,
  response_body TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- FR-4: ledger entries and transactions can never be changed or removed.
-- Mistakes are fixed by writing a new reversal transaction.
CREATE TRIGGER ledger_entries_no_update BEFORE UPDATE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger_entries is append-only: UPDATE is not allowed');
END;

CREATE TRIGGER ledger_entries_no_delete BEFORE DELETE ON ledger_entries
BEGIN
  SELECT RAISE(ABORT, 'ledger_entries is append-only: DELETE is not allowed');
END;

CREATE TRIGGER transactions_no_update BEFORE UPDATE ON transactions
BEGIN
  SELECT RAISE(ABORT, 'transactions is append-only: UPDATE is not allowed');
END;

CREATE TRIGGER transactions_no_delete BEFORE DELETE ON transactions
BEGIN
  SELECT RAISE(ABORT, 'transactions is append-only: DELETE is not allowed');
END;
