# Traceability Matrix

Links each requirement to the issue, PR, test, skill and brain note that cover it. Update the rows for the requirements your PR touches (see ADR-0004). Put the GitHub issue and PR numbers in once they exist.

Status: `Not started`, `Schema only`, `In progress`, `Done` (Done needs a passing test).

| Requirement | Summary | Issue | PR | Test | Skill | Brain note | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FR-1 | Users and per-currency wallets backed by ledger entries | - | - | planned: `backend/test/wallets.test.js` | SK-1 | [double-entry-bookkeeping](../brain/resources/double-entry-bookkeeping.md) | Schema only |
| FR-2 | Idempotent transfers | - | - | planned: `backend/test/transfers.test.js` | SK-1 | [idempotency-keys](../brain/resources/idempotency-keys.md), ADR-0001 | Schema only |
| FR-3 | Concurrent balance safety | - | - | planned: `backend/test/concurrency.test.js` | SK-1 | [sqlite-wal-and-write-locking](../brain/resources/sqlite-wal-and-write-locking.md), [testing-concurrent-transfers](../brain/resources/testing-concurrent-transfers.md), ADR-0002 | Not started |
| FR-4 | Immutable audit trail and reversals | - | - | FR-4.1 triggers: `backend/test/db.test.js`; reversal endpoint planned | - | [immutable-ledger-and-reversals](../brain/resources/immutable-ledger-and-reversals.md), ADR-0003 | In progress |
| FR-5 | Ledger reconciliation | - | - | planned: `backend/test/reconcile.test.js` | SK-1 | [double-entry-bookkeeping](../brain/resources/double-entry-bookkeeping.md) | Not started |
| FR-6 | Registration | - | - | planned | - | - | Not started |
| FR-7 | Login with 2FA (optional) | - | - | planned | - | - | Not started |
| FR-8 | Balance and history | - | - | planned | - | - | Not started |
| FR-9 | Admin console | - | - | planned | - | - | Not started |
| FR-10 | Notifications | - | - | planned | - | - | Not started |
| NFR-4 | Total money never changes except by funding | - | - | planned (with FR-3 and FR-5 tests) | SK-1 | [double-entry-bookkeeping](../brain/resources/double-entry-bookkeeping.md) | Not started |
| NFR-12 | Money as integer minor units | - | - | planned: no-float unit test (TQ-6) | - | [integer-minor-units](../brain/resources/integer-minor-units.md) | Schema only |
| PR-2 | CI on every PR | - | - | CI workflow `.github/workflows/ci.yml` | - | - | Done |
| PR-3 | Traceability matrix | - | - | - | - | [requirements-traceability](../brain/resources/requirements-traceability.md), ADR-0004 | In progress |
