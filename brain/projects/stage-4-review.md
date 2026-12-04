---
title: Stage 4 review: live demonstration and final release
type: review
author: Member 4
date: 2026-12-04
requirements: [FR-1, FR-2, FR-3, FR-4, FR-5, SK-1, SK-2, SK-3, SE-5, PR-4]
status: draft
---

# Stage 4 review: live demonstration and final release

## Summary

Stage 4 is the live review: the FRs shown in the web client, simulate-transfer run end to end, local-check and brain-query run live, one requirement walked from brain note to ADR, code and test, and the final release tag. This note holds the demo plan now; the review sections are filled in right after the demonstration.

## Key points

- Demo order and owner (about 15 minutes):
  1. Member 1: local-check live from a clean clone (`node scripts/local-check.mjs`), expect `RESULT: PASS`.
  2. Member 2: in the client, register, get funded by the admin, send money, retry the same transfer, show history and CSV (FR-1, FR-2, FR-8).
  3. Member 3: simulate-transfer on a test DB, show the two concurrent 600.00 transfers and reconciliation PASS (FR-3, FR-5, SK-1). Then reverse a transfer in the admin console and show the ledger was not edited (FR-4).
  4. Member 4: brain-query live ("why can a retried transfer not charge twice?"), then walk FR-2: [[idempotency-keys]] -> ADR-0001 -> `backend/src/services/transfers.js` -> `backend/test/transfers.test.js` and `concurrency.test.js`.
- Before the demo: back up the demo database (NFR-6); use an admin without 2FA for simulate-transfer; run the E-4 evaluation and add it to `docs/TESTING.md`.
- After the demo: tag the final release on `main` and update `CHANGELOG.md`.

## Readiness checklist

- [ ] Fresh clone, `npm ci` in `backend` and `frontend`, Node 22
- [ ] local-check PASS
- [ ] simulate-transfer PASS on a test DB
- [ ] Demo DB backed up (NFR-6)
- [ ] Every member can explain the code, skills and documents they merged
- [ ] Final tag pushed

## What worked

To fill in after the demonstration.

## What did not work

To fill in after the demonstration.

## What to change

To fill in after the demonstration.

## How it applies to our project

This is the final stage. The lessons here go into the archive so the next project starts with them.

## Related

- [[stage-3-review]]
- [[idempotency-keys]]
- [[requirements-traceability]]
- [[log]]

## Sources

- SDLC document, section 7 (Stage 4 deliverables); `docs/TESTING.md`; `docs/traceability.md`.