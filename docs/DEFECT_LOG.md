# Defect Log

Every significant defect found in the project, how it was found, how it was fixed, and the regression test that stops it coming back (TQ-8). Add a row in the same pull request as the fix. Report new defects as GitHub issues with the `bug` template (`.github/ISSUE_TEMPLATE/bug.md`) and put the issue number here.

Severity: **High** = money, security or data could be wrong or exposed. **Medium** = a feature is broken for a user. **Low** = process, build or cosmetic problem.

How found: **CI** (a CI check failed), **Test** (an automated test failed), **Review** (a pull request reviewer found it), **Manual** (found by using the app).

## Summary

| ID | Stage | Severity | Requirement | Short description | Fix PR | Regression test | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D-01 | 1 | Low | SB-1, PR-2 | Note template saved without `.md`, so `[[note-template]]` links were broken | #6 | `scripts/check-brain.mjs` (broken-link check, CI) | Closed |
| D-02 | 1 | Low | PR-2 | Hand-retyped CI scripts had typos; CI failed four times | #5 | `scripts/lint.mjs` (syntax of every JS file, CI) | Closed |
| D-03 | 2 | Medium | FR-1 | Typos in the test HTTP helper and in `services/system.js` broke wallet creation and funding | #30 | `backend/test/users.test.js`, `backend/test/wallets.test.js` | Closed |
| D-04 | 2 | Medium | FR-4, FR-9 | Test file named `reversal.test.js` and typos in the admin service; passed on Windows, failed on Linux CI (case-sensitive names) | #36 | `backend/test/reversals.test.js`, `backend/test/admin.test.js` | Closed |
| D-05 | 2 | **High** | NFR-9, NFR-10, FR-1.4 | Early user and wallet routes (`POST/GET /users`, `GET /wallets`, `GET /wallets/:id/ledger`) needed no login: anyone could list users and read any ledger | #40, reverted #41, re-merged #42 | `backend/test/access.test.js` (8 tests) | Closed |
| D-06 | 3 | Medium | FR-9.1 | Admin menu linked to `/admin/Transactions`; the router knows only `/admin/transactions`, so the page showed "not found" | #51 | `frontend/src/pages/admin/AdminLayout.test.jsx` (added with this log) | Closed |
| D-07 | 3 | **High** | NFR-11 | Login rate limit bypassed by sending many wrong passwords in parallel | #52 | `backend/test/review-fixes.test.js`: "25 wrong passwords sent at the same time...", "a successful login does not use up the attempts" | Closed |
| D-08 | 3 | **High** | NFR-11, FR-7 | A stranger who knew an account number could lock the owner out with failed logins | #52 | `backend/test/review-fixes.test.js`: "failed logins from another address...", "the same address is still blocked...", "one address cannot try many account numbers...", "many addresses together cannot guess one account..." | Closed |
| D-09 | 3 | **High** | FR-2, ADR-0001 | Idempotency keys were shared between users: user B reusing user A's key could get A's stored answer | #52 (migration 004) | `backend/test/review-fixes.test.js`: "the key table is unique per user and key"; `backend/test/transfers.test.js`: "another user who reuses a key cannot read the stored answer" | Closed |
| D-10 | 3 | Medium | FR-6.3 | The same mobile number could be registered as `+91...`, `91...` and plain | #52 | `backend/test/review-fixes.test.js`: "the same mobile number cannot be registered under another spelling", "a mobile number stored in the old form with a + is still found as taken" | Closed |
| D-11 | 3 | Medium | NFR-7, error format (SRS 3.2) | A broken `%` sequence in a URL gave 500 with a stack trace instead of 400 | #52 | `backend/test/review-fixes.test.js`: "a malformed % sequence in the address gives 400, not 500" | Closed |
| D-12 | 3 | Medium | FR-7 | Security page kept showing two-factor as "On" after an administrator turned it off | #52 | `frontend/src/pages/Security.test.jsx`: "shows Turn on and Off when an administrator turned two-factor off...", "corrects an old saved state as soon as the page opens" | Closed |
| D-13 | 3 | Low | DB-3 | Migration saved as `004_security _fixes.sql` (with a space) | #52 (commits dc1aa24, e91e51a) | `backend/test/db.test.js`: "running migrations twice applies nothing the second time" (asserts the exact migration file names) | Closed |
| D-14 | 3 | Low | FR-9.1 | The fix for D-06 renamed the menu label to lower-case "transactions" | this PR | `frontend/src/pages/admin/AdminLayout.test.jsx`: "opens the transactions page with a correctly named link" | Closed |

## Details

### D-01 Note template without `.md` (Stage 1)
- **Found by:** CI, `check-brain` reported broken `[[note-template]]` links.
- **Cause:** the file was saved as `brain/resources/note-template` with no extension.
- **Fix:** renamed the file and fixed the index (PR #6, commit 46aaa44).
- **Regression guard:** `check-brain.mjs` fails on any broken `[[wikilink]]` on every PR.

### D-02 Typos in the CI scripts (Stage 1)
- **Found by:** CI, four failed runs on PR #5.
- **Cause:** the scripts were retyped by hand instead of copied.
- **Fix:** commits 505d51d to e776338 on PR #5. Process rule added: copy files, compare hashes ([[stage-1-review]]).
- **Regression guard:** `lint.mjs` checks the syntax of every JS file first in the backend CI job.

### D-03 Typos in the test helper and wallet code (Stage 2)
- **Found by:** Test, backend tests failed on PR #30.
- **Fix:** commits bc43acb (`test-support/http.js`) and 9aa7c1c (`services/system.js`, `routes/wallets.js`).
- **Regression guard:** `users.test.js` and `wallets.test.js` exercise both files on every push.

### D-04 File name case and admin-service typos (Stage 2)
- **Found by:** CI on Linux; passed on Windows because Windows ignores letter case.
- **Fix:** commit ae51728 renamed `reversal.test.js` to `reversals.test.js` and fixed the typos in `services/admin.js`.
- **Regression guard:** `reversals.test.js` (12 tests) and `admin.test.js` (16 tests) run on Linux in CI.

### D-05 Early routes were open to anyone (Stage 2, High)
- **Found by:** Review (team: confirm who found it).
- **Impact:** any client could list all users and read any wallet's ledger, against NFR-9 and NFR-10.
- **Fix:** PR #40 locked the routes behind login and the administrator role and added `POST /admin/wallets/:id/fund`. It was merged, reverted in PR #41, and merged again unchanged as PR #42. *(Sanjay: add one line here on why #40 was reverted.)*
- **Regression guard:** `access.test.js` checks 401 and 403 on every locked route, that a user cannot open or fund another user's wallet, and that funding is a balanced, audited ledger transaction.

### D-06 Admin menu link with the wrong letter case (Stage 3)
- **Found by:** Manual (team: confirm). Clicking "Transactions" in the admin console opened "not found".
- **Fix:** PR #51 (commit f6c075d) changed the link to `/admin/transactions`.
- **Regression guard:** `AdminLayout.test.jsx` checks that every admin menu link is a route in `ADMIN_PATHS` and that every admin page has a link. No test covered this before.

### D-07 to D-12 Review findings (Stage 3)
- **Found by:** Review of the release candidate v0.1.0.
- **Fix:** PR #52 (commit 8a425c5) and migration `004_security_fixes.sql`. The details are in `CHANGELOG.md` under *Unreleased / Fixed*.
- **Regression guard:** the 10 tests in `backend/test/review-fixes.test.js`, plus the tests named in the table.

### D-13 Migration file name with a space (Stage 3)
- **Found by:** Test, `db.test.js` expects `004_security_fixes.sql`.
- **Fix:** commits dc1aa24 and e91e51a.

### D-14 Lower-case menu label (Stage 3)
- **Found by:** Review while writing the regression test for D-06.
- **Fix:** label back to "Transactions" in `AdminLayout.jsx`.

## Lessons

- Most Low and Medium defects came from retyping files and from Windows ignoring letter case. CI on Linux caught all of them.
- All four High defects were security or access problems. Code review found them, not tests. A test was written for each one *after* it was found.
- Rule from now on: a bug fix PR must add a row here **and** a test that fails without the fix.

Related brain notes: [[stage-2-review]], [[stage-3-review]], [[session-management]], [[idempotency-keys]], [[input-validation]].
