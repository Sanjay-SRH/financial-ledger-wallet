# Second Brain: Financial Ledger & Digital Wallet

Entry point for the team's knowledge base. Notes are organised with PARA and linked with wikilinks.

## Where things live

- `inbox/` unsorted new notes, waiting to be refined
- `projects/` active work with a deadline (stage plans, stage review notes)
- `areas/` ongoing responsibilities (testing, security, documentation, how we work)
- `resources/` reference material and research notes
- `archive/` inactive notes

## Start here

- [[log]] records every ingest, refine and query run
- [[note-template]] is the template for every new note
- [[stage-1-review]], [[stage-2-review]], [[stage-3-review]] and [[stage-4-review]] are the stage review notes
- [[requirements-traceability]] explains how requirements link to issues, PRs and tests

## All notes

### projects

| Note | Type | Author | What it is |
| --- | --- | --- | --- |
| [[stage-1-review]] | review | Member 1 | Stage 1: what worked, what did not, what to change |
| [[stage-2-review]] | review | Member 2 | Stage 2: design and backend implementation |
| [[stage-3-review]] | review | Member 3 | Stage 3: frontend, testing, CI, skills and release |
| [[stage-4-review]] | review | Member 4 | Stage 4: demo plan and final review (filled after the demo) |

### areas

| Note | Type | Author | What it is |
| --- | --- | --- | --- |
| [[ai-session-delivering-code-by-zip]] | ai-session | Member 1 | How the team checks and delivers every change, and how AI help is used |

### resources

| Note | Type | Author | Topic |
| --- | --- | --- | --- |
| [[double-entry-bookkeeping]] | research | Member 3 | Debits and credits for a wallet ledger |
| [[integer-minor-units]] | research | Member 3 | Why money is stored as whole minor units |
| [[immutable-ledger-and-reversals]] | research | Member 3 | An append-only ledger and how reversals fix mistakes |
| [[requirements-traceability]] | research | Member 3 | Linking requirements to issues, PRs and tests |
| [[idempotency-keys]] | research | Member 2 | Safe retries of a transfer |
| [[sqlite-wal-and-write-locking]] | research | Member 2 | WAL mode and BEGIN IMMEDIATE |
| [[testing-concurrent-transfers]] | research | Member 2 | How to test concurrent writes |
| [[wallet-and-account-design]] | research | Member 1 | Wallets, account numbers and currencies |
| [[sql-migrations]] | research | Member 1 | Numbered SQL migrations for SQLite |
| [[input-validation]] | research | Member 1 | Validating every API input |
| [[password-hashing]] | research | Member 4 | Storing passwords safely |
| [[session-management]] | research | Member 4 | Sessions, roles and login approval |
| [[in-app-notifications]] | research | Member 4 | Notifications for transfers and logins |
| [[decision-login-approval-with-open-session]] | decision | Member 4 | Why 2FA login is approved from an open session (ADR-0005) |

## Note types

- `research`: what we learned about a topic
- `decision`: why we chose something (cited by ADRs)
- `ai-session`: goal, what worked and what failed in a significant AI session
- `review`: end-of-stage review (what worked, what did not, what to change)

## Rules (from the SDLC document)

- Link notes with `[[wikilinks]]` and to requirement IDs, issues and PRs.
- Every ADR and every skill cites at least one note.
- Every change to the brain goes through a pull request.
- Every team member writes notes.
- Every PR that adds or changes a note adds one row to [[log]]. Brain PRs are merged one at a time, because they all edit the log.
- When you add a note, add it to the table above too.
