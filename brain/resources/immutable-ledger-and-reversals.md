---
title: Immutable Ledger and Reversal Transactions
type: research
author: Member 3
date: 2026-11-25
requirements: [FR-4, NFR-4, NFR-9]
status: draft
---

# Immutable Ledger and Reversal Transactions

## Summary

A Financial Ledger is append-only: once an entry is written it is never changed or deleted. A mistake is fixed by writing a new reversal transaction with the opposite entries, so the history always shows what happened and who corrected it.

## Key points

- Editing or deleting rows destroys the audit trail. Appending a correction keeps both the original and the fix visible.
- A reversal swaps the direction of every entry of the original (DEBIT becomes CREDIT and the reverse) with the same amounts, and points back to the original transaction.
- A transaction should be reversible only once, otherwise the original could be undone twice and money would be credited.
- Immutability should be enforced by the database, not only by application code, so a bug or a manual SQL statement cannot break it. SQLite triggers can raise an error on UPDATE and DELETE.
- A reversal can fail if the receiver has already spent the money. The system must check the balance and refuse, not allow a negative user balance.

## How it applies to our project 

- Triggers on `ledger-entries` and `transactions` abort every UPDATE and DELETE (FR-4.1). Tests prove it.
- `transaction.reverses_id` is UNIQUE, and a CHECK ties it to type 'reversal', so a transaction can be reversed atmost once and only reversals carry the link.
- Only an administrator can create a reversal, and only when the user has requested it (SRS section 4.4, NFR-9). The server checks the role, not only the UI.
- A wallet's stored balance is updated in the same database transaction as the new entries, so the ledger and balance never disagree.

## Related:

- [[double-entry-bookkeeping]]
- [[integer-minor-units]]
- [[log]]