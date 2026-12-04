# Financial Ledger & Digital Wallet

A digital wallet backend with a tamper-evident double-entry ledger, idempotent transfers and concurrency-safe balances, plus a web client that demonstrates every feature.

**Team: Null Pointers**

| Member | Name | Roll number |
| --- | --- | --- |
| 1 | Sanjay Kumar Tamminani (Member 1) | IMT2024056 |
| 2 | Kenche Siddharth (Member 2) | BT2024265 |
| 3 | Attuluri Aakash (Member 3) | BT2024208 |
| 4 | Vemulapalli Alekhya (Member 4) | BT2024150 |

## Tech stack

- Backend: Node.js (JavaScript)
- Database: SQLite (WAL mode)
- Frontend: React with Vite
- CI: GitHub Actions

## Repository layout

| Folder | Purpose |
| --- | --- |
| `backend/` | REST API and database code |
| `frontend/` | React web client |
| `docs/` | User guide, SRS, design documents and `adr/` (architecture decision records) |
| `brain/` | Second-brain notes (Obsidian vault) |
| `.github/` | CI workflows, issue and pull request templates |

## Getting started

Short version: `cd backend && npm ci && npm start`, create an administrator with `npm run create-admin`, then `cd frontend && npm ci && npm run dev` and open http://localhost:5173. Full steps, and how to use every page, are in the [user guide](docs/USER_GUIDE.md).

## Releases

Current version: 0.1.0. See [CHANGELOG.md](CHANGELOG.md) and [docs/releases/v0.1.0.md](docs/releases/v0.1.0.md).

## Workflow

See [docs/BRANCHING.md](docs/BRANCHING.md) for the branching strategy and pull request rules, and [AGENTS.md](AGENTS.md) for project rules that apply to people and AI assistants.
