# ADR-0003: Correct mistakes with reversal transactions

- Status: Accepted
- Date: 2026-11-27
- Deciders: Team Null Pointers
- Requirements: FR-4, FR-9, NFR-4, NFR-9

## Context

The ledger is append-only: triggers block UPDATE and DELETE on `ledger_entries` and `transactions` (FR-4.1). A transfer can still need to be undone, for example when a user asks for it. The SRS allows a reversal only by an administrator and only when the user requests it. A reversal must reference the original (FR-4.2), can happen at most once, and only if the receiver's balance covers it (FR-4.3).

## Decision

1. A reversal is a new row in `transactions` with `type = 'reversal'` and `reverses_id` set to the original transaction. It is never an edit of the original.
2. For every entry of the original it writes one entry of the **opposite direction** on the same wallet with the same amount. Reversing a transfer therefore CREDITs the sender and DEBITs the receiver. Both sides still add up to the same total, so the books stay balanced.
3. Only transactions of type `transfer` can be reversed. Funding transactions and reversals cannot be reversed.
4. The endpoint is `POST /transfers/:id/reverse` (FR-4.2). The server checks the administrator role itself, not only in the UI (NFR-9).
5. A reversal is allowed only when the user has requested it. The request is an item an administrator sees and approves in the admin console (FR-9.2). The table for these requests is added in a later migration.
6. The reversal runs in one transaction taken with `BEGIN IMMEDIATE` (ADR-0002). Inside it the server checks that the original is a transfer, that it has not been reversed, and that the receiver's balance is at least the amount. If any check fails, nothing is written.
7. The database enforces the rules too: `reverses_id` is UNIQUE (at most one reversal per transaction), and `CHECK ((type = 'reversal') = (reverses_id IS NOT NULL))` ties the link to reversals only. A second attempt gets a 409 error that names the existing reversal, so a retry is safe.
8. Every reversal is written to the audit log with the administrator and the time (FR-9.5). Administrators never edit a balance directly (FR-9.4).

## Alternatives considered

- Editing or deleting the original entries: breaks FR-4 and destroys the audit trail.
- A "voided" flag on the original row: needs an UPDATE, which the triggers block, and hides what happened.
- Negative amounts for the correcting entries: the schema requires `amount_minor > 0`, and the direction already carries the sign.
- Partial reversals: more cases to handle and test, and not required by the SRS.
- Letting a reversal push the receiver below zero: would break the rule that a user wallet never goes negative.

## Consequences

- Good: full history. The original, the reversal and the admin who did it are all visible.
- Good: reconciliation (FR-5) still holds, because a reversal adds equal debits and credits.
- Bad: a reversal can be refused if the receiver has already spent the money. The administrator has to handle that case outside the system.
- Bad: reversing funding is not supported. Fixing a wrong funding amount needs a new funding transaction, or a new ADR.
- Bad: a request table and admin screens are needed before reversals can be used end to end.

## Brain notes

- [[immutable-ledger-and-reversals]]
- [[double-entry-bookkeeping]]