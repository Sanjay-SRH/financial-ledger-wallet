---
title: Stage 1 review: requirements, design and setup
type: review
author: Member 1
date: 2026-11-28
requirements: [PR-1, PR-2, PR-3, PR-4]
status: draft
---

# Stage 1 review: requirements, design and setup

## Summary

Stage 1 covered the requirements, the design decisions and the project setup. We finished the SRS, the repository with its branch and review rules, CI on every pull request, the backend and frontend skeletons, the second brain, and four ADRs. The process worked, but we lost time to typing mistakes and a few setup problems that CI and review caught.

## Key points

- What we delivered: the SRS, the repo skeleton and rules (AGENTS.md, branching, templates), the backend scaffold with 15 passing tests, the CI pipeline, the Obsidian brain vault, the React (Vite) scaffold, and ADR-0001 to ADR-0004 with a traceability matrix.
- Every change went through a branch, a pull request and a review by another member before it reached `main`.

## What worked

- The branch, pull request, review and merge routine. Nothing was pushed straight to `main`.
- CI. It stopped broken code several times, and it found a real problem: the note template was saved without `.md`, so the brain links were broken.
- Writing the decisions down first (ADRs and the SRS) so the code has a clear target.
- The rules in AGENTS.md (integer minor units, append-only ledger, idempotency keys) and the database triggers that enforce them.

## What did not work

- Files were retyped by hand instead of copied. This caused many small typos in the CI scripts, in `index.md` and in the issue template, and CI failed four times before we copied the files.
- The note template was pushed without the `.md` extension.
- A git `index.lock` error appeared in a repository that lives inside OneDrive.
- The SRS asks for gitleaks and for ESLint and Prettier, but CI uses our own scripts. The team has not decided which one to change.
- A PR was given the wrong number in the plan, because the plan was only in chat and not in the repo.

## What to change

- Copy files, never retype them. After copying, compare the file hashes, and run the four checks (`lint`, `check-skills`, `check-brain`, `scan-secrets`) before every push.
- Keep the repository outside OneDrive, and run `git pull` before creating a branch.
- Decide whether to add gitleaks and ESLint or to change the SRS wording, and record it in an ADR.
- Keep the plan of pull requests (who pushes and who reviews) in the repo, not only in chat.
- Fix the typos in `.github/ISSUE_TEMPLATE/task.md`.

## How it applies to our project

The next stage is implementation, where the same mistakes would cost more. The rules above apply to every backend and frontend PR, and the review for Stage 2 will check whether we followed them.

## Related

- [[index]]
- [[log]]
- [[requirements-traceability]]
- [[immutable-ledger-and-reversals]]
- [[stage-2-review]] (next stage)

## Sources

- Team experience in Stage 1: pull requests, CI runs and review comments in the GitHub repository.
