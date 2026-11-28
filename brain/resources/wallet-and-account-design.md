---
title: Wallet and account design
type: research
author: Member 1
date: 2026-11-28
requirements: [FR-1, FR-6, NFR-10]
status: draft
---

# Wallet and account design

## Summary

A wallet is one balance in one currency that belongs to one user. Our design keeps the balance next to a full list of ledger entries, so the balance can always be checked against its history. Special system wallets hold the money that enters the system.

## Key points

- One wallet per user and currency. The schema enforces this with `UNIQUE (user_id, currency)`.
- Each wallet has an account number. It is what users give to each other when they send money, so it must be unique and must not reveal how many accounts exist.
- Wallets are either `user` or `system`. A user wallet can never go below zero. A system wallet, such as the funding wallet, may go negative, which is how money enters the system while the total stays zero.
- The ledger entries are the source of truth. The stored balance is a copy kept in the same database transaction as the entries, so reads are fast and reconciliation can compare the two.
- Access control: a user may only see their own wallets and entries. The server must check this on every request, because hiding links in the UI does not protect the data.
- A currency is a three-letter uppercase code. Amounts are integer minor units.

## How it applies to our project

- `wallets` has `account_number TEXT NOT NULL UNIQUE`, `currency` with a check for three uppercase letters, `kind` and `balance_minor`, plus `CHECK (kind = 'system' OR balance_minor >= 0)`.
- Creating a wallet returns the wallet with its account number and a zero balance. Optional initial funding posts a DEBIT on the system wallet and a CREDIT on the user wallet (FR-1).
- Registration creates a user and a wallet together and shows the account number (FR-6).
- Account numbers should be random rather than counting up from 1, so that one number does not let someone guess others. Which format we use is decided when the wallet endpoint is built.
- Every wallet and ledger endpoint checks that the wallet belongs to the logged-in user, unless the caller is an administrator (NFR-10).

## Related

- [[double-entry-bookkeeping]]
- [[integer-minor-units]]
- [[input-validation]]
- [[log]]

## Sources

- Martin Fowler, "Accounting Patterns": https://martinfowler.com/apsupp/accounting.pdf
- SQLite, CREATE TABLE (CHECK and UNIQUE constraints): https://www.sqlite.org/lang_createtable.html
- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
