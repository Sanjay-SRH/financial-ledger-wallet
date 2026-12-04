---
title: Idempotency keys for safe retries
type: research
author: Member 2
date: 2026-11-26
requirements: [FR-2, TQ-1, TQ-4, NFR-4]
status: draft
---

# Idempotency keys for safe retries

## Summary

An idempotency key is a unique value the client sends with a request so the server can recognise a retry of the same operation. If the same key arrives again, the server returns the first result instead of doing the work a second time. For a money transfer this is what prevents a retry from charging twice.

## Key points

- Networks fail. A client that gets no reply cannot know whether the transfer happened, so it must be able to retry safely.
- HTTP defines GET, PUT and DELETE as idempotent. POST is not, so an API that creates things with POST has to add idempotency itself. The usual way is an `Idempotency-Key` header holding a random value such as a UUID.
- The server stores the key together with a hash of the request and the response it returned.
- Same key and same request: return the stored response and do nothing else.
- Same key and a different request: this is a client mistake, so reject it with a conflict error instead of guessing.
- The key and the real work must commit together. If the key were saved first and the transfer failed, the retry would be blocked. If the transfer were saved first and the key were lost, the retry would charge again.
- The hash must not depend on formatting. Hash the parsed fields in a fixed order, not the raw text of the body.

## How it applies to our project

- `POST /transfers` requires the header (FR-2.1). `idempotency_keys` stores `user_id`, `key`, `request_hash`, `status`, `response_code` and `response_body` (FR-2.2).
- A repeat with the same body returns the stored response and moves no money (FR-2.3). A repeat with a different body returns 409 (FR-2.4).
- Failed business checks (such as insufficient funds) change nothing, so no key is stored for them (FR-2.5).
- Unit tests cover the hashing (TQ-1). Negative tests cover a reused key with a different payload and a missing key (TQ-4).
- The full design is in ADR-0001 (docs/adr/0001-idempotent-transfers-with-request-hash.md).

## Related

- [[sqlite-wal-and-write-locking]]
- [[testing-concurrent-transfers]]
- [[log]]

## Sources

- IETF draft, "The Idempotency-Key HTTP Header Field": https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/
- Stripe API docs, "Idempotent requests": https://docs.stripe.com/api/idempotent_requests
- RFC 9110, HTTP Semantics, "Idempotent Methods": https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods
