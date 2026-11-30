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
| `npm run create-admin` | Creates an administrator (see Registration below) |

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
| `POST /auth/register` | Registers a user and their first wallet. Body: `name`, `email`, `mobile`, `password` (8 to 128 characters), optional `currency` (default INR). The answer holds `user`, `wallet` and an `acknowledgement` with the account number | 201 |
| `POST /auth/login` | Logs in. Body: `account_number` (of one of the user's wallets), `password`. Returns a session, or a PENDING login request when the user has 2FA on | 200 or 202 |
| `POST /auth/login-requests/:id/poll` | The browser that logged in asks if its request was approved. Body: `poll_token`. The session token comes back once, when APPROVED | 200 |
| `GET /auth/login-requests` | The logged-in user's pending login requests | 200 |
| `POST /auth/login-requests/:id/approve` and `/deny` | The logged-in user decides one of their own requests | 200 |
| `POST /auth/two-factor` | Turns 2FA on or off for the logged-in user. Body: `enabled` (true or false) | 200 |
| `GET /auth/me` | The logged-in user and role | 200 |
| `POST /auth/logout` | Ends the session on the server | 200 |

Errors: `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `UNAUTHENTICATED` (401), `INVALID_CREDENTIALS` (401), `FORBIDDEN` (403), `USER_NOT_FOUND`, `WALLET_NOT_FOUND` and `LOGIN_REQUEST_NOT_FOUND` (404), `EMAIL_TAKEN`, `MOBILE_TAKEN`, `WALLET_EXISTS` and `LOGIN_REQUEST_CLOSED` (409), `LIMIT_EXCEEDED` (422), `TOO_MANY_ATTEMPTS` (429).

Rules the API follows:
- One wallet per user and currency. The account number is a random 12-digit number.
- `initial_funding_minor` must be a whole number from 1 to 1,000,000,000,000. It is recorded as a double-entry transaction: the system wallet for that currency is debited and the new wallet is credited, so the total across all wallets stays zero. System wallets and the system user are never returned by the API.
- The ledger response has `entries` and `next_before_id`. To read the next page, send `before_id` with that value. It is `null` on the last page.
- Writes run with `BEGIN IMMEDIATE` (see ADR-0002), and a failed request changes nothing.

## Login, sessions and roles (FR-7, NFR-9)

- A user logs in with the account number of one of their wallets and a password. Without 2FA the answer is a session token. Send it on later requests as `Authorization: Bearer <token>`. Sessions last 8 hours; logout ends one at once.
- Passwords are stored only as a salted scrypt hash (`src/auth/password.js`). Session tokens are stored only as a SHA-256 hash. A wrong account number and a wrong password give the same 401 answer.
- After 5 failed logins for the same account number within 10 minutes, further tries get 429 until the window passes (NFR-11).
- 2FA is optional and per user (`two_factor_enabled`, off by default). With it on, a correct password creates a login request with status PENDING and an in-app notification (a row in `notifications`). The user approves or denies it from a session that is already open (another device). A request not answered within 2 minutes becomes EXPIRED. Failed, denied and expired logins are written to `audit_log`, which is append-only like the ledger.
- Limit of 2FA: if a user turns it on and has no open session, nobody can approve a new login. Turn it on only while a second device stays logged in, until an administrator can switch it off (planned with the admin API, FR-9). The design is in ADR-0005.
- Roles are `user` and `admin`. A route protects itself with `requireUser(db, headers)` or `requireAdmin(db, headers)` from `src/http/auth.js`; the check is always on the server.
## Registration and the first administrator (FR-6)

- `POST /auth/register` creates the user and the first wallet in one transaction, so a failure leaves nothing behind. The response shows the account number, which the user logs in with.
- The password is stored only as a scrypt hash and is never returned or logged. The email is stored in lower case. The mobile number may contain spaces, dashes or brackets; they are removed, so the same number cannot be registered twice. Duplicate email or mobile gives 409.
- A `role` sent in the registration body is ignored. Nobody can register as an administrator.
- The first administrator is created from the command line, not over HTTP. Inside `backend/`, set the variables and run the script (the password is read from the environment so it is not left in the command history, and it is never printed):

  ```
  ADMIN_NAME="Admin" ADMIN_EMAIL=admin@example.com ADMIN_MOBILE=9876543210 ADMIN_PASSWORD=... npm run create-admin
  ```

  On Windows PowerShell, set each variable first, for example `$env:ADMIN_EMAIL = "admin@example.com"`, then run `npm run create-admin`.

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
| `src/http/` | Minimal router, the standard error format, input validation (`validate.js`, `account-input.js`) and the login checks `requireUser` and `requireAdmin` (`auth.js`) |
| `src/routes/` | One file per feature; each registers its routes on the router |
| `src/auth/` | Password hashing (scrypt) |
| `scripts/` | Command-line tools (`create-admin.js`) |
| `src/services/` | Database logic for each feature (users, wallets, system wallets, auth) |
| `migrations/` | Database schema, one numbered file per change |
| `test/` | Tests (`node --test`), using an in-memory database |
| `test-support/` | Helpers shared by tests (fresh test database, insert helpers) |

## Conventions

- Money is always an integer in minor units (paise or cents).
- The ledger is append-only: database triggers block UPDATE and DELETE on `ledger_entries` and `transactions`.
- Every error response has the shape `{ "error": { "code": "...", "message": "..." } }`.
- To change the schema, add a new migration file (for example `002_...sql`). Never edit one that has already been merged.
