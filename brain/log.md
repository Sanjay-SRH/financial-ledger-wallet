# Brain Log

Every ingest, refine and query run is recorded here, newest at the bottom.

| Date | Who | Action | Notes touched |
| --- | --- | --- | --- |
| 2026-11-22 Alekhya | Created the vault structure (PARA folders, index, log, template) | [[index]], [[note-template]] |
| 2026-11-25 | Aakash | Ingested research on double-entry bookkeeping, integer minor units and immutable ledgers | [[double-entry-bookkeeping]], [[integer-minor-units]], [[immutable-ledger-and-reversals]] |
| 2026-11-26 | Siddharth | Ingested research on idempotency keys, SQLite WAL and testing concurrent transfers | [[idempotency-keys]], [[sqlite-wal-and-write-locking]], [[testing-concurrent-transfers]] |
| 2026-11-27 | Aakash | Ingested research on requirements traceability | [[requirements-traceability]] |
| 2026-11-28 | Sanjay Kumar | Ingested research on wallet design, SQL migrations and input validation | [[wallet-and-account-design]], [[sql-migrations]], [[input-validation]] |
| 2026-11-28 | Alekhya | Ingested research on password hashing, sessions and notifications | [[password-hashing]], [[session-management]], [[in-app-notifications]] |
| 2026-11-28 | Sanjay Kumar | Wrote the Stage 1 review | [[stage-1-review]] |
| 2026-11-29 | Sanjay Kumar | Queried notes while building users and wallets (FR-1) | [[wallet-and-account-design]], [[sql-migrations]], [[input-validation]] |
| 2026-11-29 | Alekhya | Queried notes while building login and roles (FR-7) | [[password-hashing]], [[session-management]] |
| 2026-11-29 | Sanjay Kumar | Queried notes while building registration (FR-6) | [[password-hashing]], [[input-validation]] |
| 2026-11-29 | Sanjay Kumar | Rebuilt the index with every note and added a team workflow note | [[index]], [[ai-session-delivering-code-by-zip]] |
| 2026-11-29 | Alekhya | Wrote the decision note for login and 2FA, cited by ADR-0005 | [[decision-login-approval-with-open-session]], [[session-management]], [[password-hashing]] |
| 2026-11-30 | Siddharth | Queried notes while building transfers and the concurrency tests (FR-2, FR-3) | [[idempotency-keys]], [[sqlite-wal-and-write-locking]], [[testing-concurrent-transfers]] |
| 2026-12-01 | Aakash | Queried notes while building reversals, reconciliation and the admin API (FR-4, FR-5, FR-9) | [[immutable-ledger-and-reversals]], [[double-entry-bookkeeping]], [[testing-concurrent-transfers]] |
| 2026-12-01 | Alekhya | Queried notes while building balance, history, statement and notifications (FR-8, FR-10) | [[in-app-notifications]], [[wallet-and-account-design]], [[input-validation]] |
| 2026-12-01 | Sanjay Kumar | Queried notes while locking the early user and wallet routes and adding admin funding (FR-1, NFR-9, NFR-10) | [[session-management]], [[wallet-and-account-design]], [[double-entry-bookkeeping]] |
| 2026-12-02 | Siddharth | Queried notes while building the sign-up, login, dashboard, transfer and history pages (FR-2, FR-6, FR-7, FR-8) | [[integer-minor-units]], [[idempotency-keys]], [[session-management]] |
| 2026-12-02 | Aakash | Queried notes while building the admin console pages for users, wallets, transactions, reversals, reconciliation and the audit log (FR-4, FR-5, FR-9) | [[immutable-ledger-and-reversals]], [[double-entry-bookkeeping]], [[session-management]] |
| 2026-12-03 | Alekhya | Queried notes while building the notification bell and notifications page (FR-10) | [[in-app-notifications]], [[session-management]], [[input-validation]] |
| 2026-12-03 | Sanjay Kumar | Queried notes while writing the agent skills simulate-transfer, local-check and the three brain skills (SK-1, SK-2, SK-3) | [[idempotency-keys]], [[testing-concurrent-transfers]], [[requirements-traceability]] |
| 2026-12-03 | Siddharth | Queried notes while writing the user guide (FR-2, FR-6, FR-7, FR-8, FR-9, FR-10) | [[idempotency-keys]], [[session-management]], [[in-app-notifications]] |
| 2026-12-03 | Aakash | Queried notes while closing the traceability matrix and preparing release v0.1.0 | [[requirements-traceability]], [[double-entry-bookkeeping]], [[integer-minor-units]] |
| 2026-12-04 | Sanjay Kumar | Queried notes while fixing the review findings on login limits, idempotency key scope and mobile numbers | [[idempotency-keys]], [[session-management]], [[testing-concurrent-transfers]] |
| 2026-12-04 | Aakash | Ingested the Stage 2, 3 and 4 review notes into inbox (brain-ingest, evaluation E-3) | [[stage-2-review]], [[stage-3-review]], [[stage-4-review]] |
| 2026-12-04 | Aakash | Refined the three review notes from inbox to projects, added them to the index and linked them from the Stage 1 review (brain-refine, E-3) | [[index]], [[stage-1-review]], [[stage-2-review]], [[stage-3-review]], [[stage-4-review]] |
| 2026-12-04 | Aakash | Queried "why can a retried transfer not charge twice?" for the skill evaluation (brain-query, E-3) | [[idempotency-keys]], [[testing-concurrent-transfers]] |