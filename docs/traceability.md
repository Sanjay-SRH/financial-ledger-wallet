# Traceability Matrix

Links each requirement to the issue, PR, test, skill and brain note that cover it. Update the rows for the requirements your PR touches (see ADR-0004). Put the GitHub issue and PR numbers in once they exist.

Status: `Not started`, `Schema only`, `In progress`, `Done` (Done needs a passing test). State at release v0.1.0: every row is Done.

| Requirement | Summary | Issue | PR | Test | Skill | Brain note | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FR-1 | Users and per-currency wallets backed by ledger entries | #11 | - | `backend/test/users.test.js`, `backend/test/wallets.test.js`, `backend/test/access.test.js`, `backend/test/validate.test.js` | SK-1 | [double-entry-bookkeeping](../brain/resources/double-entry-bookkeeping.md) | Done |
| FR-2 | Idempotent transfers | #15, #17 | - | `backend/test/transfers.test.js`, `backend/test/concurrency.test.js`, `frontend/src/pages/Transfer.test.jsx` | SK-1 | [idempotency-keys](../brain/resources/idempotency-keys.md), ADR-0001 | Done |
| FR-3 | Concurrent balance safety | #16 | - | `backend/test/concurrency.test.js`, `backend/test/transfers.test.js` | SK-1 | [sqlite-wal-and-write-locking](../brain/resources/sqlite-wal-and-write-locking.md), [testing-concurrent-transfers](../brain/resources/testing-concurrent-transfers.md), ADR-0002 | Done |
| FR-4 | Immutable audit trail and reversals | #19 | - | `backend/test/db.test.js` (triggers, FR-4.1), `backend/test/reversals.test.js` | - | [immutable-ledger-and-reversals](../brain/resources/immutable-ledger-and-reversals.md), ADR-0003 | Done |
| FR-5 | Ledger reconciliation | #20 | - | `backend/test/reconcile.test.js` | SK-1 | [double-entry-bookkeeping](../brain/resources/double-entry-bookkeeping.md) | Done |
| FR-6 | Registration | #12 | - | `backend/test/registration.test.js`, `frontend/src/pages/Register.test.jsx` | - | [password-hashing](../brain/resources/password-hashing.md), [input-validation](../brain/resources/input-validation.md) | Done |
| FR-7 | Login with 2FA (optional) | #23 | - | `backend/test/auth.test.js`, `backend/test/password.test.js`, `frontend/src/pages/Login.test.jsx`, `frontend/src/pages/Security.test.jsx` | - | [decision-login-approval-with-open-session](../brain/resources/decision-login-approval-with-open-session.md), [password-hashing](../brain/resources/password-hashing.md), [session-management](../brain/resources/session-management.md), ADR-0005 | Done |
| FR-8 | Balance and history | #24 | - | `backend/test/history.test.js`, `backend/test/csv.test.js`, `frontend/src/pages/Dashboard.test.jsx`, `frontend/src/pages/History.test.jsx` | - | [wallet-and-account-design](../brain/resources/wallet-and-account-design.md) | Done |
| FR-9 | Admin console | #21, #22 | - | `backend/test/admin.test.js`, `frontend/src/pages/admin/*.test.jsx` | - | [immutable-ledger-and-reversals](../brain/resources/immutable-ledger-and-reversals.md), ADR-0003 | Done |
| FR-10 | Notifications | #25 | - | `backend/test/notifications.test.js`, `frontend/src/pages/Notifications.test.jsx`, `frontend/src/components/NotificationBell.test.jsx` | - | [in-app-notifications](../brain/resources/in-app-notifications.md) | Done |
| NFR-4 | Total money never changes except by funding | - | - | `backend/test/concurrency.test.js`, `backend/test/transfers.test.js`, `backend/test/reconcile.test.js` | SK-1 | [double-entry-bookkeeping](../brain/resources/double-entry-bookkeeping.md) | Done |
| NFR-9 | Administrator rights are checked on the server | - | - | `backend/test/admin.test.js`, `backend/test/access.test.js` | - | [session-management](../brain/resources/session-management.md) | Done |
| NFR-10 | A user reaches only their own wallets and data | - | - | `backend/test/history.test.js`, `backend/test/notifications.test.js`, `backend/test/access.test.js` | - | [session-management](../brain/resources/session-management.md) | Done |
| NFR-12 | Money as integer minor units | - | - | `backend/test/transfers.test.js` (exact amounts), `backend/test/validate.test.js`, `frontend/src/lib/money.test.js`, `frontend/src/pages/Transfer.test.jsx` | - | [integer-minor-units](../brain/resources/integer-minor-units.md) | Done |
| PR-2 | CI on every PR | - | - | CI workflow `.github/workflows/ci.yml`, `scripts/check-skills.mjs` | SK-2 | - | Done |
| PR-3 | Traceability matrix | - | - | - | - | [requirements-traceability](../brain/resources/requirements-traceability.md), ADR-0004 | Done |
| SE-2 | Architecture and design documents with UML and ER diagrams | - | - | - | - | [sqlite-wal-and-write-locking](../brain/resources/sqlite-wal-and-write-locking.md), ADR-0001 to ADR-0005 | Done (`docs/DESIGN.md`) |
| SE-4 | Development plan and task breakdown | - | - | - | - | [stage-3-review](../brain/projects/stage-3-review.md) | Done (`docs/DEV_PLAN.md`) |
| TQ-7 | Skill evaluations recorded before each stage | - | - | `docs/TESTING.md` (E-3) | SK-1, SK-2, SK-3 | [stage-3-review](../brain/projects/stage-3-review.md) | Done |
| TQ-8 | Defect log with a regression test per defect | - | #51, #52 | `docs/DEFECT_LOG.md`, `backend/test/review-fixes.test.js`, `frontend/src/pages/admin/AdminLayout.test.jsx` | - | [stage-3-review](../brain/projects/stage-3-review.md) | Done |

## Agent skills (SK)

| Skill | Requirement | Issue | Files | Test | Brain notes |
| --- | --- | --- | --- | --- | --- |
| SK-1 simulate-transfer | Two wallets, idempotent transfer, two concurrent transfers, reconciliation, summary | #18 | `.claude/skills/simulate-transfer/SKILL.md`, `backend/scripts/simulate-transfer.js` | `backend/test/simulate.test.js` | [idempotency-keys](../brain/resources/idempotency-keys.md), [testing-concurrent-transfers](../brain/resources/testing-concurrent-transfers.md) |
| SK-2 local-check | Build, tests, start server, one read-only call, PASS or FAIL | #13 | `.claude/skills/local-check/SKILL.md`, `scripts/local-check.mjs` | run by hand, and the steps are the CI steps | [testing-concurrent-transfers](../brain/resources/testing-concurrent-transfers.md) |
| SK-3 brain-ingest, brain-refine, brain-query | Maintain the second brain, every skill cites a note | #26 | `.claude/skills/brain-ingest/`, `.claude/skills/brain-refine/`, `.claude/skills/brain-query/` | `node scripts/check-skills.mjs` in CI | [requirements-traceability](../brain/resources/requirements-traceability.md) |
