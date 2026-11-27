# ADR-0002: Serialise transfers with BEGIN IMMEDIATE in WAL mode

- Status: Accepted
- Date: 2026-11-26
- Deciders: Team Null Pointers
- Requirements: FR-3, NFR-4, NFR-5, TQ-2, TQ-4

## Context

Parallel transfers from the same wallet must never corrupt a balance or overdraw it (FR-3). A transfer reads the sender's balance, checks it, and then writes. If two transfers read the same balance before either writes, both can pass the check and the wallet is overdrawn.

SQLite allows only one writer at a time. A normal `BEGIN` (deferred) takes no lock until the first write, so the balance read is not protected. Taking the lock later can also fail with `SQLITE_BUSY` when another writer got in between.

## Decision

1. Every transfer runs inside one transaction started with `BEGIN IMMEDIATE`. In better-sqlite3 this is `db.transaction(fn).immediate(...)`. The write lock is taken before the balance is read, so reading, checking and writing happen as one atomic step.
2. The database uses WAL mode and `busy_timeout = 5000` (already set in `src/db/connection.js`). A writer that finds the lock taken waits up to 5 seconds instead of failing at once (FR-3.4). Readers (balance, history) do not take the write lock and are not blocked by a writer.
3. The balance check and all writes (transaction, entries, balance updates, idempotency key) are in the same transaction. Any failure rolls everything back (FR-3.2, NFR-5).
4. The schema is a second line of defence: `CHECK (kind = 'system' OR balance_minor >= 0)` on `wallets` makes it impossible to store a negative user balance even if application code is wrong.
5. If the lock cannot be obtained within the timeout, the API returns a retryable 503 error. The client can retry safely because transfers are idempotent (ADR-0001).
6. Transfers must stay short: no network calls, no waiting, and no slow work inside the transaction.

## Alternatives considered

- Deferred `BEGIN` with a retry on `SQLITE_BUSY`: more code, retry storms under load, and an easy place for mistakes.
- A per-wallet lock in application memory: does not protect against a second process or connection on the same database file.
- Optimistic locking with a version column: extra column, and every conflict needs a retry loop.
- A different database with row-level locks: outside the chosen stack, and not needed at this scale.

## Consequences

- Good: simple and correct. Only transfers the balance covers succeed, and the rest fail with insufficient funds (FR-3.3). There are no deadlocks, because there is a single write lock.
- Good: total money is conserved, which supports NFR-4.
- Bad: all writes are serialised, so write throughput is limited to one transfer at a time. That is enough for the targets in NFR-1 (20 concurrent clients, p95 under 200 ms on a laptop).
- Note: better-sqlite3 is synchronous, so inside a single Node process two transfers cannot interleave anyway. `BEGIN IMMEDIATE` is what protects us when two connections or processes use the same file, for example a second server started by mistake, a script such as the simulate-transfer skill, or the concurrency tests that open several connections. We rely on the database, not on the event loop.
- Tests: concurrency tests open several connections to one temporary database file and fire many transfers at once (an in-memory database cannot be shared between connections).

## Brain notes

- [[sqlite-wal-and-write-locking]]
- [[testing-concurrent-transfers]]
