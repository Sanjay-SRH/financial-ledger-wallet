# Backend

REST API for the Financial Ledger & Digital Wallet. Node.js with SQLite (better-sqlite3).

## Requirements

- Node.js 22 or newer (check with `node -v`)

## Commands

Run these inside the `backend/` folder.

| Command | What it does |
| --- | --- |
| `npm install` | Installs dependencies (use `npm ci` in CI) |
| `npm test` | Runs all tests against a fresh in-memory database |
| `npm start` | Applies pending migrations and starts the API on port 3000 |
| `npm run dev` | Same as start, restarting when files change |

Check that it runs: start the server, then open `http://localhost:3000/health`. It returns `{"status":"ok"}`.

## Notes

- `.npmrc` sets `ignore-scripts=true`. The SQLite library ships ready-made binaries, so nothing has to be compiled on your machine.
- Do not commit `node_modules/` or the `data/` folder; both are in `.gitignore`.

## Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port the API listens on |
| `DB_PATH` | `backend/data/ledger.db` | SQLite file; created automatically |

## Folder layout

| Path | Purpose |
| --- | --- |
| `src/server.js` | Starts the server: opens the database, runs migrations, listens |
| `src/app.js` | Builds the router; new routes are registered here |
| `src/config.js` | Reads settings |
| `src/db/connection.js` | Opens SQLite with WAL mode, foreign keys and a busy timeout |
| `src/db/migrate.js` | Applies the numbered `.sql` files in `migrations/` |
| `src/http/` | Minimal router and the standard error format |
| `migrations/` | Database schema, one numbered file per change |
| `test/` | Tests (`node --test`), using an in-memory database |
| `test-support/` | Helpers shared by tests (fresh test database, insert helpers) |

## Conventions

- Money is always an integer in minor units (paise or cents).
- The ledger is append-only: database triggers block UPDATE and DELETE on `ledger_entries` and `transactions`.
- Every error response has the shape `{ "error": { "code": "...", "message": "..." } }`.
- To change the schema, add a new migration file (for example `002_...sql`). Never edit one that has already been merged.
