---
title: Stage 2 review: design and backend implementation
type: review
author: Member 2
date: 2026-12-01
requirements: [FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, SK-3, SE-3, SE-4]
status: draft
---

# Stage 2 review: design and backend implementation

## Summary

Stage 2 (2026-11-29 to 2026-12-01) turned the SRS and the four Stage 1 ADRs into a working backend. Every backend requirement from FR-1 to FR-10 landed in its own pull request with tests, and ADR-0005 recorded the 2FA design. The routine from [[stage-1-review]] held up, but typos still cost CI rounds, and one security gap (open early routes, D-05) was only found by review.

## Key points

- Delivered: users and wallets with initial funding (PR #30), login, sessions, roles and optional 2FA (PR #31), registration and the create-admin script (PR #32), idempotent concurrency-safe transfers (PR #33), reversals, reconciliation and the admin API (PR #36), balance, history, CSV statement and notifications (PR #39), locked early routes and admin funding (PR #40, #42).
- Design: ADR-0005 and the decision note [[decision-login-approval-with-open-session]]; migrations `002_auth.sql` and `003_registration.sql`.
- Brain: the index and log were rebuilt (PR #34); every code PR added a brain-query row to [[log]]; the AI-session note [[ai-session-delivering-code-by-zip]] was written.
- Tests: from 15 at the end of Stage 1 to 196 backend tests at the end of Stage 2, all green in CI.
- Plan: the issues #11 to #26 were created on 2026-11-28, one per feature, with an owner each. See `docs/DEV_PLAN.md`.

## What worked

- One feature per pull request, each naming its requirement IDs. Reviews were small and fast.
- Writing the transfer tests from the SRS first (FR-2.1 to FR-2.6, FR-3.3) made the transfer PR (#33) correct on the first design.
- The database triggers from Stage 1 (append-only ledger) meant the reversal code could not cheat even by mistake.
- Querying the brain before each feature: [[idempotency-keys]] and [[sqlite-wal-and-write-locking]] gave the transfer design directly.

## What did not work

- Retyping files was still happening: PR #33 needed seven "typo" commits, PR #30 four. See D-03 and D-04 in `docs/DEFECT_LOG.md`.
- A file named `reversal.test.js` passed on Windows and failed on Linux CI (D-04).
- The early user and wallet routes from PR #30 needed no login (D-05, High). Tests checked that the routes worked, not that strangers were refused.
- PR #40 was merged, reverted (#41) and merged again (#42) the same day, which made the history confusing.
- Two brain PRs (#37, #38) only added log rows; their titles did not say which feature they belonged to.
- The SRS asked for architecture diagrams (SE-2); none were added in this stage.

## What to change

- For every route, write a test that a stranger gets 401 and a normal user gets 403 where needed, not only the happy path.
- Name files exactly as in the plan, all lower case, and run the tests on Linux (CI) before asking for review.
- Do not merge until CI is green **and** a reviewer approved; a revert should be the exception.
- Put the brain-query log row in the same PR as the feature.
- Add the design document with the ER and sequence diagrams before the release.

## How it applies to our project

Stage 3 adds the frontend, the product skill and the release. The access-test rule above applies to every admin page, and the Stage 3 review checks whether the typo and revert problems stopped.

## Related

- [[stage-1-review]]
- [[stage-3-review]]
- [[decision-login-approval-with-open-session]]
- [[ai-session-delivering-code-by-zip]]
- [[session-management]]
- Issues: #11 to #26. PRs: #30 to #43.

## Sources

- GitHub pull requests #30 to #43, CI runs and review comments; `docs/DEFECT_LOG.md`.