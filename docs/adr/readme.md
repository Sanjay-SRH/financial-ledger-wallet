# Architecture Decision Records

An ADR records one important decision: what we chose, why, and what we gave up. Write one whenever a choice would be hard to guess from the code alone.

## How to write one

1. Copy `0000-template.md` to the next free number, for example `0005-short-title.md`.
2. Fill in every section. Keep it to one page.
3. Cite at least one brain note in "Brain notes" (project rule: every ADR cites a note).
4. Open a PR. The decision is accepted when the PR is merged.
5. Never edit an accepted ADR to change the decision. Write a new ADR that supersedes it and set the old one's status to "Superseded by ADR-000N".

## Index

| ADR | Title | Status | Requirements |
| --- | --- | --- | --- |
| [0001](0001-idempotent-transfers-with-request-hash.md) | Idempotent transfers with a stored request hash | Accepted | FR-2, TQ-1, TQ-4 |
| [0002](0002-serialise-transfers-with-begin-immediate.md) | Serialise transfers with BEGIN IMMEDIATE in WAL mode | Accepted | FR-3, NFR-4, NFR-5, TQ-2, TQ-4 |
| [0003](0003-reversal-transactions.md) | Correct mistakes with reversal transactions | Accepted | FR-4, FR-9, NFR-9 |
| [0004](0004-traceability-matrix-in-the-repo.md) | Keep the traceability matrix in the repo | Accepted | PR-3 |
| [0005](0005-optional-2fa-with-approval-from-an-open-session.md) | Optional 2FA with approval from an open session | Accepted | FR-7, NFR-9, NFR-11 |
