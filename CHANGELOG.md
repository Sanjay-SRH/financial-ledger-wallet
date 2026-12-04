# Changelog 

All notable changes to this project are recorded here. Format follows Keep a Changelog.

## [Unreleased]

## [0.1.0] - 2026-12-03

First release. Every requirement in `docs/traceability.md` is done

### Added
- Backend: users and per-currency wallets, double-entry ledger in integer minor units, append-only ledger and audit log enforced by database triggers (FR-1, FR-4, NFR-12).
- Idempotent transfers with an Idempotency-Key, safe under concurrent request (FR-2, FR-3, ADR-0001, ADR-0002).
- Reversal transactions and ledger reconciliation (FR-4, FR-5, ADR-0003).
- Registration, scrypt password hashing, sessions, login rate limit and optional two-factor login approved from an open session (FR-6, FR-7, ADR-0005).
- Balance, paged history and CSV statement (FR-8). In-app notifications (FR-10).
- Administrator API: users, wallets transactions, audit log, login requests, funding, turn off 2FA (FR-9).
- Web client: register, login, dashboard, send money, history and statement, security page, notification bell, and the admin console (FR-5, FR-9, FR-10).
- Continuous integration: backend and frontend tests, frontend build, skills and brain validation, secret scan.
- Repository skeleton, README, AGENTS.md, branching strategy and GitHub templates.
- User guide (`docs/USER_GUIDE.md`) and setup steps in the README.
- Agent skills in `/claude/skills/`: simulate-transfer (SK-1), local-check (SK-2), brain-ingest, brain-refine and brain-query (SK-3).
