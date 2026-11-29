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

## API

All bodies are JSON. Money is always an integer in minor units (paise, cents). Every error has the shape `{ "error": { "code": "...", "message": "..." } }`.

| Method and path | What it does | Success |
| --- | --- | --- |
| `GET /health` | Checks that the server and database are up | 200 |
| `POST /users` | Creates a user. Body: `name`, `email` | 201 |
| `GET /users` | Lists users. Query: `limit` (1 to 500, default 100) | 200 |
| `GET /users/:id` | Reads one user | 200 |
| `POST /wallets` | Creates a wallet. Body: `user_id`, `currency` (3 capital letters), optional `initial_funding_minor` | 201 |
| `GET /wallets` | Lists wallets. Query: `user_id`, `limit` | 200 |
| `GET /wallets/:id` | Reads one wallet with its `account_number` and `balance_minor` | 200 |
| `GET /wallets/:id/ledger` | Ledger entries of a wallet, newest first. Query: `limit` (1 to 200, default 50), `before_id` (cursor) | 200 |

Errors: `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `USER_NOT_FOUND` and `WALLET_NOT_FOUND` (404), `EMAIL_TAKEN` and `WALLET_EXISTS` (409), `LIMIT_EXCEEDED` (422).

Rules the API follows:
- One wallet per user and currency. The account number is a random 12-digit number.
- `initial_funding_minor` must be a whole number from 1 to 1,000,000,000,000. It is recorded as a double-entry transaction: the system wallet for that currency is debited and the new wallet is credited, so the total across all wallets stays zero. System wallets and the system user are never returned by the API.
- The ledger response has `entries` and `next_before_id`. To read the next page, send `before_id` with that value. It is `null` on the last page.
- Writes run with `BEGIN IMMEDIATE` (see ADR-0002), and a failed request changes nothing.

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
| `src/http/` | Minimal router, the standard error format and input validation (`validate.js`) |
| `src/routes/` | One file per feature; each registers its routes on the router |
| `src/services/` | Database logic for each feature (users, wallets, system wallets) |
| `migrations/` | Database schema, one numbered file per change |
| `test/` | Tests (`node --test`), using an in-memory database |
| `test-support/` | Helpers shared by tests (fresh test database, insert helpers) |

## Conventions

- Money is always an integer in minor units (paise or cents).
- The ledger is append-only: database triggers block UPDATE and DELETE on `ledger_entries` and `transactions`.
- Every error response has the shape `{ "error": { "code": "...", "message": "..." } }`.
- To change the schema, add a new migration file (for example `002_...sql`). Never edit one that has already been merged.
