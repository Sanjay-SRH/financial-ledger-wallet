---
title: Stage 3 review: frontend, testing, CI, skills and release
type: review
author: Member 3
date: 2026-12-04
requirements: [TQ-1, TQ-2, TQ-3, TQ-4, TQ-5, TQ-6, TQ-7, TQ-8, SK-1, SK-2, SK-3, PR-2, PR-4]
status: draft
---

# Stage 3 review: frontend, testing, CI, skills and release

## Summary

Stage 3 (2026-12-02 to 2026-12-04) finished the React client, added the five agent skills, wrote the user guide and prepared release v0.1.0. A review of the release candidate found six real defects, four of them security problems, and all were fixed with regression tests. At submission: 208 backend and 125 frontend tests pass, and every skill evaluation passes (`docs/TESTING.md`, E-3).

## Key points

- Frontend: sign-up, login, dashboard, transfer, history and security pages (PR #44, #45), admin console (PR #46), notification bell and page (PR #47).
- Skills: simulate-transfer (SK-1), local-check (SK-2), brain-ingest, brain-refine, brain-query (SK-3) in PR #48. All pass `check-skills` and the E-3 evaluation.
- Docs: user guide (PR #49), release notes and changelog for v0.1.0 (PR #50).
- Defects: D-06 to D-14 in `docs/DEFECT_LOG.md`, fixed in PR #51 and #52, each with a regression test.
- Test documentation, defect log and development plan added (`docs/TESTING.md`, `docs/DEFECT_LOG.md`, `docs/DEV_PLAN.md`).

## What worked

- Reviewing the release candidate as if we were attackers. It found the parallel login bypass (D-07), the owner lock-out (D-08) and shared idempotency keys (D-09) before the demo.
- One test file for the review fixes (`review-fixes.test.js`) made it easy to show each finding is fixed.
- simulate-transfer reproduces the whole money story in one command: idempotent retry, a refused key reuse, one of two concurrent 600.00 transfers wins, reconciliation PASS.
- local-check gave one PASS/FAIL line for the whole project on each laptop.
- Frontend tests mock the API client, so they run without a server and stay fast.

## What did not work

- The admin menu link `/admin/Transactions` (D-06) shipped because no test clicked through the menu. The regression test came only with the defect log.
- The migration was first saved with a space in its name (D-13); the hand-copy problem from Stage 1 is not fully gone.
- Skill evaluations and the defect log were not written down as we went (TQ-7, TQ-8). They were reconstructed at the end of the stage from PRs and commits.
- The development plan was still only in chat (issues existed, but no plan file), as warned in [[stage-1-review]].
- Some commit messages ("Fixed some errors", "edited few typo errors") do not say what changed. PR #51 has no description.
- The v0.1.0 release is described in the changelog but no git tag exists yet.
- Open from Stage 1: CI uses our own lint and secret-scan scripts, while the SRS names ESLint, Prettier and gitleaks (NFR-8, NFR-15). Still no ADR for this.

## What to change

- A bug fix PR must add a row to `docs/DEFECT_LOG.md` and a test that fails without the fix.
- Run the skill evaluation and update `docs/TESTING.md` before the submission, not after.
- Commit messages say *what* was fixed; every PR has a description.
- Tag `v0.1.0` (or `v1.0.0` after the demo) on `main` and push the tag.
- Decide on ESLint/Prettier/gitleaks vs. our scripts and write ADR-0006.
- Add the architecture and ER diagrams (SE-2) and the OpenAPI file (SE-7) before Stage 4.

## How it applies to our project

Stage 4 is the live review. Everything we demonstrate (FRs in the client, simulate-transfer, local-check, brain-query, a requirement walked from note to ADR to code to test) must work from a clean clone. [[stage-4-review]] holds the checklist.

## Related

- [[stage-2-review]]
- [[stage-4-review]]
- [[idempotency-keys]]
- [[session-management]]
- [[input-validation]]
- [[testing-concurrent-transfers]]
- PRs: #44 to #52.

## Sources

- GitHub pull requests #44 to #52, CI runs, `CHANGELOG.md`, `docs/TESTING.md` (run R-3, evaluation E-3), `docs/DEFECT_LOG.md`.