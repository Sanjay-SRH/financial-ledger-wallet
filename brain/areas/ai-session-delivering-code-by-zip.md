---
title: How the team checks and delivers every change
type: ai-session
author: Member 1
date: 2026-11-29
requirements: [PR-1, PR-2, NFR-8]
status: draft
---

# How the team checks and delivers every change

## Summary

Every change reaches `main` in the same way: the team decides what to build from the SRS, one member pushes a small branch from their own account, the CI checks run, a second member reviews, and only then is it merged. A coding assistant was used to prepare some of the files. It does not replace any step above: the team chooses the work, the tests and CI decide whether the code is accepted, and a person reads and approves every pull request. This note records what worked, what failed and the rules we follow now.

## Goal

Ship one feature per pull request (users and wallets, login and roles, registration, then transfers and the rest) with CI green on the first push, and keep the traceability matrix, README and tests in step with the code.

## How a change is made

1. The team picks the requirement IDs from the SRS and assigns the pull request to a member.
2. The files for the change are prepared together with a script that writes them and checks each file hash.
3. The member creates the branch from an up-to-date `main`, runs the files, and runs the tests and the four CI checks locally.
4. The member pushes from their own account and opens the pull request with the repo template.
5. A different member reviews it, and CI must be green before merge.

## What worked

- Running `npm test`, `lint`, `check-brain` and `scan-secrets` before every push.
- Whole files instead of diffs, so a copy cannot leave half of an old edit behind.
- The fix script prints OK or MISMATCH from a SHA-256 hash, so "something is different" becomes "this exact file is wrong".
- Reading the first error line of the CI log: the file name and line number in the stack trace point to the typo.
- Small pull requests with one feature each, a test for every rule in the SRS, and requirement IDs in the traceability matrix.
- A second member reviews every pull request before merge, as in Stage 1.

## What failed

- Files typed by hand got typos. The CI logs showed `.RUN` for `.run`, `INSRET` for `INSERT`, `walllet`, `parselimit` for `parseLimit`, `userId` spelled differently, and a missing function name. Each one cost a CI round.
- Files saved with a wrong name or in the wrong folder (`transfer.js` instead of `transfers.js`, a missing `transfer-worker.js`). Windows ignores letter case, but GitHub's CI runs on Linux, which does not.
- A branch created before pulling `main` caused merge conflicts in `README.md` and `app.js`.
- A repository inside OneDrive locked folders during `git pull`, and git opened Vim for the merge message.
- Dependencies were not installed on one laptop, and a very new Node version was used instead of Node 22.

## Rules we follow now

- Copy the files exactly or run the script. Never retype code.
- Run `git checkout main`, then `git pull`, then create the branch.
- Install packages with `npm install` and use Node 22, the same version as CI.
- Run `cd backend`, `npm test` and the four checks before every push, and read the first error line if anything fails.
- Keep the repository outside OneDrive. If git opens Vim, press Esc, type `:wq` and press Enter.
- Every pull request names its requirement IDs so the matrix and the tests are updated with it.

## Use of AI assistance

A coding assistant (Claude) helped prepare files for several pull requests. We record this openly. What it did not do: it did not decide the requirements, it did not merge anything, and its output was never accepted without the tests, the CI checks and a human review. What we learned is that its output needs the same checks as anyone's code, so the checks above are not optional.

## Related

- [[stage-1-review]]
- [[requirements-traceability]]
- [[log]]

## Sources

- Team experience in Stage 2: CI logs and review comments on the pull requests in the GitHub repository.
