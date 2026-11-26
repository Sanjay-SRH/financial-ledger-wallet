---
title: Double-entry bookkeeping for a wallet ledger
type: research
author: Member 3
date: 2026-11-25
requirements: [FR-1, FR-2, FR-5, NFR-4]
status: draft
---

# Double-Entry Bookkeeping for a Wallet Ledger

## Summary

In double-entry logs every money movement is recorded as at least two entries, a debit and a credit, of the same total amount. Because the two sides always match, money cannot appear or vanish by accident, and the logs can be checked at any time by adding up the entries.

## Key points

- A transaction is a group of entries. The total of its debits must equal as of the credits.
- Balance is never "edited". It is the result of adding up entries, so the entries are the source of truth and the stored balance is only a fast copy.
- In a wallet system the user's balance is money the platform owes the user. A Credit on a user wallet increases it and a Debit decreases it.
- Money entering the system (initial funding) needs a counterpart. A special system wallet is debited while the user wallet is credited, so the system wallet goes negative and total across all wallets stays zero.
- Checking the logs means two sums: credit equal debits overall, and each wallet's stored balance equals credits minus debits of its entries.

## How it applies to our project 

- `ledger_entries` has `direction` (DEBIT or CREDIT) and a positive `amount_minor`. A transfer writes two rows in one database transaction: DEBIT the sender, CREDIT the receiver (FR-2).
- Wallets have `kind`'user' or 'system'. Only system wallets may go negative, which keeps funding inside the same double-entry rule.
- `GET /admin/reconcile` computes the two sums above and returns pass or fail without repairing anything (FR-5).
- This is the basis of NFR-4: no sequence of requests may change the total money in the system, except through explicit funding transactions.

## Related

- [[integer-minor-units]]
- [[immutable-ledger-and-reversals]]
- [[log]]