---
title: SQL migrations for a SQLite database
type: research
author: Member 1
date: 2026-11-28
requirements: [FR-1, FR-4, NFR-5]
status: draft
---

# SQL migrations for a SQLite database

## Summary

A migration is a numbered SQL file that changes the database structure from one version to the next. Applying the files in order, and recording which ones have run, makes every copy of the database (developer laptops, tests, CI) end up with the same structure.

## Key points

- Migrations only go forward. A migration that has been merged is never edited. A change is a new, higher-numbered file.
- The database remembers what has run in a table (`schema_migrations`), so a migration runs once and the runner can skip the finished ones.
- Each migration runs in its own transaction, so a failure part-way leaves the database as it was before.
- SQLite has limits on `ALTER TABLE`. It can add and rename columns, but changing or dropping a constraint usually means creating a new table, copying the rows and renaming it.
- Tests use a fresh in-memory database and apply every migration, so the tests check the real schema.
- Constraints and triggers are part of the schema. Ours include the CHECK rules on wallets and the triggers that block UPDATE and DELETE on the ledger.

## How it applies to our project

- `backend/migrations/001_core.sql` creates users, wallets, transactions, ledger entries and idempotency keys, and the append-only triggers (FR-4.1).
- `src/db/migrate.js` applies the numbered files and records them in `schema_migrations`.
- Later features add new files, for example `002_...sql` for login requests and `003_...sql` for notifications. Nobody edits `001_core.sql`.
- Because ledger tables cannot be changed with UPDATE, a data fix is written as a new migration or as a reversal transaction, never as a manual edit.
- Two people adding a migration at the same time can pick the same number. The second PR renames its file to the next free number before merging.

## Related

- [[wallet-and-account-design]]
- [[immutable-ledger-and-reversals]]
- [[log]]

## Sources

- Martin Fowler, "Evolutionary Database Design": https://martinfowler.com/articles/evodb.html
- SQLite, ALTER TABLE: https://www.sqlite.org/lang_altertable.html
- SQLite, Transactions: https://www.sqlite.org/lang_transaction.html
