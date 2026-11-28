---
title: In-app notifications for transfers
type: research
author: Member 4
date: 2026-11-28
requirements: [FR-10, FR-7, NFR-5]
status: draft
---

# In-app notifications for transfers

## Summary

An in-app notification is a row in the database that the frontend reads and shows to the user. The important design question is consistency: a notification must exist exactly when the event happened, so it is written in the same database transaction as the event, and the frontend fetches it by asking the server.

## Key points

- A notification table needs the user it is for, a type, a short text, a read flag and a time.
- For a successful transfer, write the notifications in the same transaction as the transfer. If the transfer rolls back, the notifications roll back with it, so nobody is told about money that never moved. This idea is known as a transactional outbox.
- A failed transfer is rolled back, which would erase a notification written inside it. The notification for the user who started it is therefore written in a separate, small write after the rollback.
- The frontend can get notifications by polling (asking every few seconds) or by a server push such as server-sent events. Polling is the simplest and enough for this project. Server-sent events can be added later.
- The text must never contain a password, a hash or a session token (FR-10.3), and it should show only what the user is allowed to see.
- Notifications are not part of the ledger and are not append-only. A user marking one as read is a normal update.

## How it applies to our project

- FR-10.1: after a successful transfer, both the sender and the receiver get a notification.
- FR-10.2: after a failed transfer, only the user who started it is notified.
- FR-7: the login approval request also reaches the user as an in-app notification.
- The notification write must not make a transfer slower or fail it (NFR-5). If it fails after a committed transfer, the transfer still stands.
- Tests check who is notified in each case, that a rolled-back transfer leaves no notification for the receiver, and that no secret appears in a notification.
- The frontend shows unread notifications and marks them as read.

## Related

- [[session-management]]
- [[idempotency-keys]]
- [[sqlite-wal-and-write-locking]]
- [[log]]

## Sources

- Transactional outbox pattern: https://microservices.io/patterns/data/transactional-outbox.html
- MDN, Server-sent events: https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events
- SQLite, Transactions: https://www.sqlite.org/lang_transaction.html
