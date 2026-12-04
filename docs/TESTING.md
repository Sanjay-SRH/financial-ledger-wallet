# Test Documentation

How the Financial Ledger & Digital Wallet is tested, and the recorded results of every test run and skill evaluation before each stage submission (TQ-7). The defects found and their regression tests are in [DEFECT_LOG.md](DEFECT_LOG.md) (TQ-8). Requirement-to-test links are in [traceability.md](traceability.md).

## 1. Test plan

| Level | Tool | Where | Covers |
| --- | --- | --- | --- |
| Unit (TQ-1) | `node:test` | `backend/test/transfers.test.js` (`hashTransferRequest`), `validate.test.js`, `password.test.js`, `csv.test.js`; `frontend/src/lib/*.test.js` | Accounting math, request hashing, input validation, money formatting |
| Integration (TQ-2) | `node:test` + in-memory SQLite | `backend/test/db.test.js`, `transfers.test.js` ("a failure in the middle of a transfer rolls everything back"), `reversals.test.js` (rollback) | Triggers, constraints, transactions and rollback |
| System / end-to-end (TQ-3) | `node:test` over real HTTP | `users`, `wallets`, `transfers`, `reversals`, `reconcile`, `access` tests | FR-1 to FR-5 through the API |
| Negative (TQ-4) | `node:test` | `transfers.test.js`, `concurrency.test.js`, `validate.test.js`, `review-fixes.test.js` | Negative / zero / non-integer amounts, insufficient funds, bad keys, malformed IDs, concurrent transfers |
| Isolated DB in CI (TQ-5) | GitHub Actions | `.github/workflows/ci.yml` | Every test creates its own in-memory or temporary database |
| No floating point (TQ-6) | `node:test`, Vitest, `lint.mjs` | `transfers.test.js` ("amounts stay exact..."), `frontend/src/lib/money.test.js`; lint forbids `parseFloat`/`toFixed` in `backend/src` | Integer minor units |
| Frontend | Vitest + Testing Library | `frontend/src/**/*.test.jsx` | Every page and component |
| Skills (TQ-7) | the skills themselves | section 3 below | SK-1, SK-2, SK-3 |

**Entry criteria for a stage submission:** all CI jobs green on `main`, then the skill evaluation in section 3 is run and recorded here.

## 2. Test results

### Run R-3 — Stage 3 submission, 2026-12-04, `main` at 115e5b5 + this PR

Environment: Windows 11, Node 22.16.0, npm 10.9.2, fresh `npm ci` in `backend` and `frontend`.

| Suite | Command | Tests | Passed | Failed | Time |
| --- | --- | --- | --- | --- | --- |
| Backend | `cd backend && npm test` | 208 | 208 | 0 | 54.2 s |
| Frontend | `cd frontend && npm test` | 125 (23 files) | 125 | 0 | ~37 s |
| Lint | `node scripts/lint.mjs` | 62 JS files | OK | – | – |
| Skills validation | `node scripts/check-skills.mjs` | 5 skills | OK | – | – |
| Brain validation | `node scripts/check-brain.mjs` | 16 notes + 3 index files | OK | – | – |
| Secret scan | `node scripts/scan-secrets.mjs` | 184 files | OK | – | – |

Backend tests per file: access 8, admin 16, auth 25, concurrency 5, csv 4, db 12, health 3, history 11, notifications 15, password 4, reconcile 9, registration 18, reversals 12, review-fixes 10, simulate 2, transfers 23, users 8, validate 8, wallets 15.

Frontend: 122 tests before this PR, plus 3 new regression tests in `AdminLayout.test.jsx` (D-06, D-14).

### Earlier runs (from the pull requests)

| Run | Stage | Date | Backend tests | Frontend tests | Source |
| --- | --- | --- | --- | --- | --- |
| R-1 | 1 | 2026-11-28 | 15 passed | scaffold only | [[stage-1-review]] |
| R-2 | 2 | 2026-12-02 | 196 passed | – | PR #40 / #42 description |

## 3. Skill evaluations (TQ-7)

Each skill is run as written in its `SKILL.md`, and the result is compared with what the skill promises. A skill **passes** when every step runs without manual fixes and the report matches the expected output.

### Evaluation E-3 — Stage 3, 2026-12-04

| Skill | Req. | How it was run | Expected | Actual | Result |
| --- | --- | --- | --- | --- | --- |
| simulate-transfer | SK-1 | Server on a fresh test DB (`DB_PATH=<temp>/sim.db`, port 3917), `npm run create-admin`, then `npm run simulate-transfer` | 11 checks PASS, `RESULT: PASS` | 11/11 PASS, `RESULT: PASS` | **PASS** |
| local-check | SK-2 | `node scripts/local-check.mjs` from the repo root | 4 steps PASS, `RESULT: PASS` | 4/4 PASS, `RESULT: PASS` | **PASS** |
| brain-ingest | SK-3 | Used to add the Stage 2, 3 and 4 notes in this PR: copied the template to `brain/inbox/`, filled it, added a log row, ran `check-brain` | Valid note in `inbox/`, log row, check OK | 3 notes created, 1 log row, `Brain: OK` | **PASS** |
| brain-refine | SK-3 | Moved the three notes from `brain/inbox/` to `brain/projects/` with `git mv`, added them to the index, linked them from [[stage-1-review]], log row, `check-brain` | Notes in the right PARA folder, index rows, no broken links | 3 notes moved, 3 index rows, `Brain: OK` | **PASS** |
| brain-query | SK-3 | Question: "Which notes explain why a retried transfer is not charged twice?" Read `index.md`, searched `grep -ril idempot brain` | Names the right notes and logs the query | Found [[idempotency-keys]] and [[testing-concurrent-transfers]] (ADR-0001 cites the first); log row added | **PASS** |

simulate-transfer output (account numbers are from the throw-away test DB):

```
PASS  two test wallets created
PASS  administrator funded wallet A with 1000.00
PASS  balances before: A 1000.00, B 0.00
PASS  transfer of 100.00 with an Idempotency-Key succeeded
PASS  the same key and body gave back the same transfer (transfer 2)
PASS  the repeat did not move money twice
PASS  the same key with another amount was refused (status 409)
PASS  of two concurrent transfers of 600.00 exactly one succeeded (statuses 201 and 422)
PASS  no money was created or lost (A 300.00 + B 700.00 = 1000.00)
PASS  neither balance is negative
PASS  reconciliation reports PASS (status PASS)

Summary: A 1000.00 -> 300.00, B 0.00 -> 700.00
RESULT: PASS
```

local-check output:

```
PASS  frontend build
PASS  backend tests
PASS  frontend tests
PASS  server starts and GET /health answers ok

RESULT: PASS
```

The simulate-transfer skill is also covered automatically by `backend/test/simulate.test.js` (it runs the script against a test server, and checks it fails clearly with a wrong admin password).

**Observations from E-3**
- simulate-transfer needs an administrator **without** two-factor login; the skill says so. Worth keeping in the Stage 4 demo script.
- local-check takes about 2 minutes on a laptop because it runs both full test suites.
- The brain skills have no automated test beyond `check-skills` / `check-brain` (format only). Their evaluation is the manual run above.

### Earlier evaluations

| Eval | Stage | Skills available | Result |
| --- | --- | --- | --- |
| E-1 | 1 | brain-ingest (manual process, skill file came later) | 13 research notes added by all four members (target was 10) and pass `check-brain` |
| E-2 | 2 | brain-query used on every code PR (see `brain/log.md`); SKILL.md files added in PR #48 | Not formally recorded at the time. Recorded from E-3 on. |

## 4. How to record the next run

1. Run section 2's commands and the five skills in section 3 on a fresh `npm ci`.
2. Add a new run (R-n) and evaluation (E-n) with the date, commit, numbers and PASS/FAIL.
3. If anything fails, open a `bug` issue and add a row to [DEFECT_LOG.md](DEFECT_LOG.md).