---
title: SQLite WAL mode and write locking
type: research
author: Member 2
date: 2026-11-26
requirements: [FR-3, NFR-5, NFR-1]
status: draft
---

# SQLite WAL mode and write locking

## Summary

SQLite lets many connections read at once but only one write at a time. In WAL (write-ahead log) mode, readers and the writer do not block each other. To make a "read the balance, then write" step safe, a transaction has to take the write lock at its start with `BEGIN IMMEDIATE`, and a busy timeout makes other writers wait instead of failing at once.

## Key points

- Only one connection can write at a time, in any journal mode. WAL changes who can read while a write is happening, not how many writers there can be.
- In WAL mode, readers see a consistent snapshot and are not blocked by the writer, and the writer is not blocked by readers. WAL works for database files, not for `:memory:` databases.
- A plain `BEGIN` is deferred: it takes no lock until the first read or write. A transaction that reads first and writes later can find that another writer got in between, and it can fail with `SQLITE_BUSY`.
- `BEGIN IMMEDIATE` takes the write lock straight away. Everything after it, including the balance check, happens while no other writer can change the data.
- `busy_timeout` makes SQLite wait for the lock up to the given number of milliseconds. After that it returns `SQLITE_BUSY`.
- better-sqlite3 is synchronous. Its `db.transaction(fn)` helper wraps a function in BEGIN and COMMIT (or ROLLBACK on an error), and `.immediate` on the returned function uses `BEGIN IMMEDIATE`.
- Because the library is synchronous, one Node process runs one transaction at a time. The lock matters when there is a second connection or process on the same file.
- Keep write transactions short. A long one makes every other writer wait.

## How it applies to our project

- `src/db/connection.js` sets WAL mode (for files), `foreign_keys = ON` and `busy_timeout = 5000`.
- Each transfer runs with `.immediate()` so the balance check and the writes are one atomic step (FR-3.1, FR-3.2). Any error rolls everything back (NFR-5).
- Reads such as balance and history do not need the write lock, so they stay fast while a transfer is running (NFR-2).
- All writes are serialised, which limits throughput to one transfer at a time. That is enough for NFR-1 on a developer laptop.
- The decision is recorded in ADR-0002 (docs/adr/0002-serialise-transfers-with-begin-immediate.md).

## Related

- [[idempotency-keys]]
- [[testing-concurrent-transfers]]
- [[log]]

## Sources

- SQLite, Write-Ahead Logging: https://www.sqlite.org/wal.html
- SQLite, Transactions (DEFERRED, IMMEDIATE, EXCLUSIVE): https://www.sqlite.org/lang_transaction.html
- SQLite, `sqlite3_busy_timeout()`: https://www.sqlite.org/c3ref/busy_timeout.html
- better-sqlite3 API, Transactions: https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md
