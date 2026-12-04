# ADR-0001: Idempotent transfers with a stored request hash

- Status: Accepted
- Date: 2026-11-26
- Deciders: Team Null Pointers
- Requirements: FR-2, TQ-1, TQ-4, NFR-4

## Context

A client that does not get a response (timeout, dropped connection, double click) will retry `POST /transfers`. Without protection, a retry moves the money twice. POST is not idempotent by definition in HTTP, so the API has to provide this safety itself.

The SRS requires: a missing `Idempotency-Key` header is rejected (FR-2.1); the key is stored with a hash of the body and the response (FR-2.2); the same key with the same body returns the stored response and moves no money (FR-2.3); the same key with a different body is rejected as a conflict (FR-2.4); failed business checks change nothing (FR-2.5).

## Decision

1. `POST /transfers` requires an `Idempotency-Key` header. A missing or empty key returns 400.
2. The server computes a SHA-256 hash of the transfer fields (sender, receiver, amount) after parsing the JSON and writing them in a fixed key order. Whitespace and the order of fields in the client's JSON do not change the hash.
3. Each transfer runs in one database transaction that takes the write lock first (see ADR-0002). Inside it, in this order:
   1. Look up the key in `idempotency_keys`.
   2. If found and the hash is different, return 409 and write nothing.
   3. If found and the hash is the same, return the stored status code and body and write nothing.
   4. If not found, run the business checks (wallets exist, same currency, sender is not receiver, amount is a positive integer, enough balance). If a check fails, roll back and return the error. No key is stored, so a later retry is evaluated again (for example after the sender is funded).
   5. If all checks pass, write the transaction, the DEBIT and CREDIT entries, update both balances, and insert the key row with `status = 'completed'` and the response. Commit.
4. The key row and the money movement commit together or not at all. Because the lookup happens after the write lock is taken, two simultaneous requests with the same key are processed one after the other, and the second one replays the first one's result.
5. The primary key of `idempotency_keys` is the pair (`user_id`, `key`), so every user has their own keys and one user's key can never block or reveal another user's transfer (changed in migration 004). Clients should send a random UUID per logical transfer.

## Alternatives considered

- No server-side protection, clients dedupe themselves: cannot be trusted and does not satisfy FR-2.
- A unique client-supplied transfer id with no stored response: stops the double charge, but a retry gets an error instead of the original result, and a reused id with different data is not detected.
- Storing the key without a body hash: cannot tell a harmless retry from a client bug that reuses a key for a different transfer.
- An in-memory cache of keys: lost on restart or crash, so a retry after a crash could charge twice.

## Consequences

- Good: safe retries, durable across crashes, and the key and the money always agree because they commit in one transaction.
- Good: easy to test: same key and body twice gives one transfer; same key with a different amount gives 409 (TQ-4).
- Bad: an extra row per successful transfer, and the hash input must stay stable. If the transfer fields change, the hash function must be versioned.
- Bad: keys are global, not per user. Two users who send the same key would collide, so keys must be random UUIDs. Scoping keys by user is a possible later improvement.
- Bad: keys are never deleted for now. An expiry job can be added later if the table grows.
- The `status` column has a value `in_progress` that this design never exposes, because the key row is written and completed in the same transaction. It is kept in the schema for a possible future change.

## Brain notes

- [[idempotency-keys]]
- [[sqlite-wal-and-write-locking]]
