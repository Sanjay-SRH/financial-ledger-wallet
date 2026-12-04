# Development Plan and Task Breakdown

The plan for building the Financial Ledger & Digital Wallet (SE-4): stages, milestones, who owns what, and every task with its issue, pull request and status.

> **History of this file.** Until Stage 3 the plan lived in GitHub issues #11 to #26 and in the team chat ([[stage-1-review]] flagged this). This file was written at the end of Stage 3 from the issues, pull requests and commit history, so Stages 1 to 3 show what was planned **and** what actually happened. From now on the plan is kept here and updated in every PR that changes it.

## 1. Team and ownership

| Member | Name | GitHub | Owns |
| --- | --- | --- | --- |
| Member 1 | Sanjay Kumar Tamminani | Sanjay-SRH | Repo, CI skeleton, users and wallets (FR-1), registration (FR-6), local-check (SK-2), release (PR-4) |
| Member 2 | Kenche Siddharth | onwardhospitile006 | CI pipeline, transfers (FR-2), concurrency (FR-3), transfer page, simulate-transfer (SK-1), user guide |
| Member 3 | Attuluri Aakash | Aakash-cloud1 | Backend scaffold, reversals (FR-4), reconciliation (FR-5), admin API and pages (FR-9), traceability |
| Member 4 | Vemulapalli Alekhya | Vemulapalli-Alekhya | Brain vault, login and 2FA (FR-7), balance and history (FR-8), notifications (FR-10), brain skills (SK-3) |

Every PR is reviewed by a member who is not its author (`docs/BRANCHING.md`).

## 2. Milestones

| Stage | Dates | Goal | Exit criteria | Status |
| --- | --- | --- | --- | --- |
| 1 Requirements | 2026-11-18 to 11-28 | SRS, repo and CI skeleton, brain vault, ≥10 research notes, AGENTS.md, ADR-0001 to 0004 | CI green; 13 notes; [[stage-1-review]] | Done |
| 2 Design and backend | 2026-11-28 to 12-01 | FR-1 to FR-10 in the API, ADR-0005, brain-query on every PR | All backend issues closed with tests; [[stage-2-review]] | Done (diagrams added later in T-4.6) |
| 3 Testing, CI, frontend, skills | 2026-12-02 to 12-04 | Web client, five skills, user guide, v0.1.0, test docs, defect log | 208 backend + 125 frontend tests pass; skill evaluation E-3 PASS; [[stage-3-review]] | Done |
| 4 Review | after 12-04 | Live demo, final tag | Checklist in [[stage-4-review]] | Planned |

## 3. Task breakdown

Status: Done, Open, Planned. Estimates are rough person-days (d), added when this file was written; correct them if your real numbers differ.

### Stage 1 — Requirements and setup

| ID | Task | Req. | Owner | Est. | Issue | PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-1.1 | Repo skeleton, AGENTS.md, branching rules, templates | SB-4, PR-1 | M1 | 1d | – | #1 | Done |
| T-1.2 | Backend scaffold: SQLite schema, migrations, triggers, health endpoint | DB-1..3, FR-4.1 | M1, M3 | 2d | – | #2, #4 | Done |
| T-1.3 | Obsidian vault: PARA, index, log, note template | SB, PARA | M4 | 0.5d | – | #3, #6 | Done |
| T-1.4 | CI: lint, tests, secret scan, skill and brain checks | PR-2, TQ-5 | M2 | 1d | – | #5 | Done |
| T-1.5 | Research notes (≥10, every member) | SB-6 | All | 1d each | – | #7, #8, #28, #29 | Done |
| T-1.6 | ADR-0001 idempotency, ADR-0002 concurrency | SE-3 | M2 | 0.5d | – | #8 | Done |
| T-1.7 | ADR-0003 reversals, ADR-0004 traceability matrix | SE-3, SE-5 | M3 | 0.5d | – | #9 | Done |
| T-1.8 | React (Vite) scaffold with API client and money helpers | NFR-12 | M4 | 1d | – | #10 | Done |
| T-1.9 | SRS (FR, NFR, SK) | SE-1 | All | 2d | – | (PDF) | Done |
| T-1.10 | Stage 1 review note | SB-2 | M1 | 0.5d | – | #27 | Done |

### Stage 2 — Design and backend

| ID | Task | Req. | Owner | Est. | Issue | PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-2.1 | Users and wallets API with initial funding | FR-1 | M1 | 2d | #11 | #30 | Done |
| T-2.2 | Login, sessions, roles, optional 2FA | FR-7 | M4 | 2d | #23 | #31 | Done |
| T-2.3 | ADR-0005 and decision note for 2FA | SE-3 | M4 | 0.5d | #23 | #35 | Done |
| T-2.4 | Registration endpoint and create-admin script | FR-6 | M1 | 1d | #12 | #32 | Done |
| T-2.5 | Idempotent transfer endpoint | FR-2 | M2 | 2d | #15 | #33 | Done |
| T-2.6 | Concurrency safety and tests | FR-3, TQ-4 | M2 | 1d | #16 | #33 | Done |
| T-2.7 | Reversal endpoint | FR-4 | M3 | 1d | #19 | #36 | Done |
| T-2.8 | Reconciliation endpoint | FR-5 | M3 | 1d | #20 | #36 | Done |
| T-2.9 | Admin console API | FR-9 | M3 | 1.5d | #21 | #36 | Done |
| T-2.10 | Balance, history, CSV statement | FR-8 | M4 | 1d | #24 | #39 | Done |
| T-2.11 | Notifications | FR-10 | M4 | 1d | #25 | #39 | Done |
| T-2.12 | Lock early routes, admin funding (defect D-05) | NFR-9, NFR-10 | M1 | 1d | #11 | #40, #42 | Done |
| T-2.13 | Rebuild brain index and log, AI-session note | SB-1, AI policy | M1 | 0.5d | – | #34, #43 | Done |
| T-2.14 | Stage 2 review note | SB-2 | M2 | 0.5d | – | this PR | Done |

### Stage 3 — Frontend, testing, CI, skills, release

| ID | Task | Req. | Owner | Est. | Issue | PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-3.1 | Sign-up, login, dashboard, transfer, history, security pages | FR-2, FR-6..8 | M2 | 2d | #17 | #44, #45 | Done |
| T-3.2 | Admin console pages | FR-4, FR-5, FR-9 | M3 | 2d | #22 | #46 | Done |
| T-3.3 | Notification bell and page | FR-10 | M4 | 1d | #25 | #47 | Done |
| T-3.4 | simulate-transfer skill and script | SK-1 | M2 (pushed by M1) | 1d | #18 | #48 | Done |
| T-3.5 | local-check skill and script | SK-2 | M1 | 0.5d | #13 | #48 | Done |
| T-3.6 | brain-ingest, brain-refine, brain-query skills | SK-3 | M4 (pushed by M1) | 1d | #26 | #48 | Done |
| T-3.7 | User guide and setup steps | SE-7 | M2 | 1d | – | #49 | Done |
| T-3.8 | Release notes and changelog v0.1.0 | PR-4 | M3 | 0.5d | #14 | #50 | Done (tag still missing, T-4.5) |
| T-3.9 | Fix admin menu link (D-06) | FR-9.1 | M3 | 0.25d | – | #51 | Done |
| T-3.10 | Fix review findings D-07 to D-13 | NFR-11, FR-2, FR-6.3, FR-7 | M1 | 1d | – | #52 | Done |
| T-3.11 | Test documentation and skill evaluation E-3 | TQ-7 | M3 | 0.5d | – | this PR | Done |
| T-3.12 | Defect log, missing regression test for D-06 | TQ-8 | M3 | 0.5d | – | this PR | Done |
| T-3.13 | Development plan (this file) | SE-4 | M1 | 0.5d | – | this PR | Done |
| T-3.14 | Stage 3 review note | SB-2 | M3 | 0.5d | – | this PR | Done |

### Stage 4 — Review (open work)

| ID | Task | Req. | Owner | Est. | Issue | PR | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-4.1 | Run evaluation E-4 and record it in `docs/TESTING.md` | TQ-7 | M3 | 0.25d | to open | – | Planned |
| T-4.2 | Rehearse the demo script in [[stage-4-review]] from a clean clone | Stage 4 | All | 0.5d | to open | – | Planned |
| T-4.3 | Back up the demo database | NFR-6 | M1 | 0.1d | to open | – | Planned |
| T-4.4 | Fill in the Stage 4 review note after the demo | SB-2 | M4 | 0.25d | to open | – | Planned |
| T-4.5 | Tag the release on `main` and publish the GitHub release | PR-4 | M1 | 0.1d | #14 (reopen) | – | Open |
| T-4.6 | Architecture document with component, ER and sequence diagrams (`docs/DESIGN.md`) | SE-2 | M3 | 1d | – | this PR | Done |
| T-4.7 | OpenAPI (Swagger) file for every endpoint | SE-7 | M2 | 1d | to open | – | Open |
| T-4.8 | ADR-0006: ESLint/Prettier/gitleaks vs. our own scripts | NFR-8, NFR-15, SE-3 | M4 | 0.25d | to open | – | Open |
| T-4.9 | Fill the PR column of `docs/traceability.md` | SE-5 | M3 | 0.25d | to open | – | Open |

## 4. Dependencies

```
T-1.2 schema ──► T-2.1 users/wallets ──► T-2.5 transfers ──► T-2.7 reversals ──► T-3.2 admin pages
                      │                       │                 T-2.8 reconcile ─┘
                      ▼                       ▼
                 T-2.4 registration      T-2.6 concurrency ──► T-3.4 simulate-transfer
T-2.2 login/roles ──► every protected route (T-2.9, T-2.10, T-2.12) ──► T-3.1 user pages
all features ──► T-3.8 release ──► T-3.10 review fixes ──► T-4.x demo and final tag
```

## 5. Risks

| Risk | Effect | What we do |
| --- | --- | --- |
| Hand-retyped files | CI failures, wasted rounds (D-02 to D-04, D-13) | Copy files, compare hashes, run the four checks before push |
| Windows vs. Linux file-name case | Passes locally, fails in CI (D-04, D-06) | Lower-case names; CI on Linux is the judge |
| Security gaps found late | High defects D-05, D-07 to D-09 | Access tests (401/403) for every route; attacker-style review before release |
| Repo inside OneDrive | git `index.lock` errors | Keep the clone outside OneDrive |
| Plan only in chat | Wrong PR numbers, unclear owners | This file, updated in each PR |

Related: [[stage-1-review]], [[stage-2-review]], [[stage-3-review]], [[stage-4-review]], [[requirements-traceability]]. Tests and defects: [TESTING.md](TESTING.md), [DEFECT_LOG.md](DEFECT_LOG.md).
