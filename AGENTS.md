# AGENTS.md

Instructions for people working in this repository.

## Project 

Financial Ledger & Digital Wallet: A backend (Node.js, SQLite) and a React web client.
    Core Requirements:  FR - 1 WALLETS
                        FR - 2 idempotent trandfers
                        FR - 3 concurreny safety
                        FR - 4 immutable audit trail
                        FR - 5 recounciliation

## Layout

- `backent\` REST API and database
- `frontend\` React (Vite) client
- `docs\` SRS, design, `adr\` decision records
- `brain\` second-brain notes
- `.github\` workflows and templates

## Commands

Fill these in as the code lands (keep this list accurate):

- Backend install: `cd backend && npm install`
- Backend test: `cd backend && npm test`
- Backend start: `cd backend && npm start`
- Frontend install and run: `cd frontend && npm install && npm run dev`

## Rules that must never be broken 

1. **Money is stored as integer minor units** (paise or cents). Never use floating point for amounts.
2. **The ledger is append-only** Never write code that updates or deletes ledger entries or transaction. Corrections are new reversal transactions.
3. **Every transfer runs in one databse transactions** that either fully comits or fully rolls back.
4. **Transefers require an `Idempotency-Key` header.** A repeated key with the same body returns the original result; with a different body it is rejected.
5. **Validate every API input.** Reject negative, zero and non-integer amounts, and malformed IDs.
6. **Never store or log plain-text passwords or secrets.**

## Conventions

- Branch from `main` as `feature/<short-topic>`, `fx/<short-topics>` or `docs/<short-topic>`. Never push directly to `main`.
- Every change goes through a pull request with at least one review from another member.
- Write tests for new behaviour. CI must pass before merging.
- Keep commits small, with clear messages.

## AI usage policy

- AI assistants may be used, but a human must review every AI-generated change before it is merged.
- Every member must be able to explain every line they commit.
- Never paste secrets, tokens or credentials into an AI tool.
- Note significant AI sessions in the `brain/` notes.
