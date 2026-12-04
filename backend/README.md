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
| `npm run simulate-transfer` | Checks transfers on a running server (the simulate-transfer skill) |

Check that it runs: start the server, then open `http://localhost:3000/health`. It returns `{"status":"ok"}`.

## API

All bodies are JSON. Money is always an integer in minor units (paise, cents). Every error has the shape `{ "error": { "code": "...", "message": "..." } }`.

| Method and path | What it does | Success |
| --- | --- | --- |
| `GET /health` | Checks that the server and database are up | 200 |
| `POST /users` | Administrator only. Creates a user without a password (the user cannot log in). Body: `name`, `email`. People register with `POST /auth/register` | 201 |
| `GET /users` | Administrator only. Lists users. Query: `limit` (1 to 500, default 100) | 200 |
| `GET /users/:id` | Administrator only. Reads one user | 200 |
| `POST /wallets` | Login needed. Opens a wallet. Body: `currency` (3 capital letters). A user opens their own wallet with a zero balance. An administrator may also send `user_id` and `initial_funding_minor` | 201 |
| `GET /wallets` | Administrator only. Lists wallets. Query: `user_id`, `limit` | 200 |
| `GET /wallets/:id` | Administrator only. Reads one wallet with its `account_number` and `balance_minor` | 200 |
| `GET /wallets/:id/ledger` | Administrator only. Ledger entries of a wallet, newest first. Query: `limit` (1 to 200, default 50), `before_id` (cursor) | 200 |
| `POST /transfers` | Moves money between two wallets of the same currency. Needs login and the header `Idempotency-Key`. Body: `from_account_number` (one of the user's own wallets), `to_account_number`, `amount_minor`, optional `note` | 201 |
| `GET /transfers/:id` | Reads one transfer. Only the sender, the receiver and administrators can see it | 200 |
| `POST /auth/register` | Registers a user and their first wallet. Body: `name`, `email`, `mobile`, `password` (8 to 128 characters), optional `currency` (default INR). The answer holds `user`, `wallet` and an `acknowledgement` with the account number | 201 |
| `POST /auth/login` | Logs in. Body: `account_number` (of one of the user's wallets), `password`. Returns a session, or a PENDING login request when the user has 2FA on | 200 or 202 |
| `POST /auth/login-requests/:id/poll` | The browser that logged in asks if its request was approved. Body: `poll_token`. The session token comes back once, when APPROVED | 200 |
| `GET /auth/login-requests` | The logged-in user's pending login requests | 200 |
| `POST /auth/login-requests/:id/approve` and `/deny` | The logged-in user decides one of their own requests | 200 |
| `POST /auth/two-factor` | Turns 2FA on or off for the logged-in user. Body: `enabled` (true or false) | 200 |
| `GET /auth/me` | The logged-in user and role | 200 |
| `POST /auth/logout` | Ends the session on the server | 200 |
| `GET /me/wallets` | The logged-in user's own wallets, each with `balance_minor`, `ledger_balance_minor` and `verified` | 200 |
| `GET /me/wallets/:id` | One of the user's own wallets (another user's wallet gives 404) | 200 |
| `GET /me/wallets/:id/history` | Debits and credits of the wallet, newest first. Query: `limit` (1 to 200, default 50), `before_id` (cursor) | 200 |
| `GET /me/wallets/:id/statement.csv` | The wallet's entries as a CSV download | 200 |
| `GET /notifications` | The logged-in user's notifications, newest first. Query: `unread` (`true` or `false`), `limit`, `before_id`. The answer also has `unread_count` | 200 |
| `POST /notifications/:id/read` | Marks one of the user's notifications as read | 200 |
| `POST /notifications/read-all` | Marks all of the user's notifications as read | 200 |
| `POST /transfers/:id/reverse` | Administrator only. Reverses a transfer with a new reversal transaction. Optional body: `note` | 201 |
| `POST /admin/wallets/:id/fund` | Administrator only. Adds money to a user wallet through a ledger transaction from the system wallet. Body: `amount_minor` | 201 |
| `GET /admin/reconcile` | Administrator only. Checks the whole ledger against the wallet balances and reports PASS or FAIL. Changes nothing | 200 |
| `GET /admin/users` | Administrator only. Lists users. Query: `role`, `q` (text in name or email), `limit` (1 to 500), `after_id` | 200 |
| `GET /admin/wallets` | Administrator only. Lists wallets of every kind. Query: `user_id`, `currency`, `kind` (`user` or `system`), `account_number`, `limit`, `after_id` | 200 |
| `GET /admin/transactions` | Administrator only. Lists transactions, newest first. Query: `type`, `account_number`, `user_id`, `limit` (1 to 200, default 50), `before_id` | 200 |
| `GET /admin/audit-log` | Administrator only. Lists the audit log, newest first. Query: `event`, `actor_user_id`, `limit`, `before_id` | 200 |
| `GET /admin/login-requests` | Administrator only. Pending login requests of all users | 200 |
| `POST /admin/login-requests/:id/approve` and `/deny` | Administrator only. Decides a pending login request | 200 |
| `POST /admin/users/:id/disable-two-factor` | Administrator only. Turns 2FA off for a user | 200 |

Errors: `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `IDEMPOTENCY_KEY_REQUIRED` (400), `UNAUTHENTICATED` (401), `INVALID_CREDENTIALS` (401), `FORBIDDEN` (403), `USER_NOT_FOUND`, `WALLET_NOT_FOUND`, `LOGIN_REQUEST_NOT_FOUND`, `NOTIFICATION_NOT_FOUND` and `TRANSFER_NOT_FOUND` (404), `EMAIL_TAKEN`, `MOBILE_TAKEN`, `WALLET_EXISTS`, `LOGIN_REQUEST_CLOSED`, `ALREADY_REVERSED` and `IDEMPOTENCY_KEY_REUSED` (409), `LIMIT_EXCEEDED`, `SAME_ACCOUNT`, `CURRENCY_MISMATCH` and `INSUFFICIENT_FUNDS` (422), `TOO_MANY_ATTEMPTS` (429), `DATABASE_BUSY` (503).

Rules the API follows:
- One wallet per user and currency. The account number is a random 12-digit number.
- `initial_funding_minor` must be a whole number from 1 to 1,000,000,000,000. It is recorded as a double-entry transaction: the system wallet for that currency is debited and the new wallet is credited, so the total across all wallets stays zero. System wallets and the system user are never returned by the API.
- The ledger response has `entries` and `next_before_id`. To read the next page, send `before_id` with that value. It is `null` on the last page.
- Writes run with `BEGIN IMMEDIATE` (see ADR-0002), and a failed request changes nothing.

## Login, sessions and roles (FR-7, NFR-9)

- A user logs in with the account number of one of their wallets and a password. Without 2FA the answer is a session token. Send it on later requests as `Authorization: Bearer <token>`. Sessions last 8 hours; logout ends one at once.
- Passwords are stored only as a salted scrypt hash (`src/auth/password.js`). Session tokens are stored only as a SHA-256 hash. A wrong account number and a wrong password give the same 401 answer.
- Rate limit (NFR-11), counted over 10 minutes and written down before the password is checked, so parallel requests cannot get around it: 5 failed tries per account number from one client address, 20 from one address in total, 50 for one account number from all addresses. Further tries get 429 until the window passes. A stranger therefore cannot lock the owner out from the owner's address. A correct password does not count.
- 2FA is optional and per user (`two_factor_enabled`, off by default). With it on, a correct password creates a login request with status PENDING and an in-app notification (a row in `notifications`). The user approves or denies it from a session that is already open (another device). A request not answered within 2 minutes becomes EXPIRED. Failed, denied and expired logins are written to `audit_log`, which is append-only like the ledger.
- Limit of 2FA: if a user turns it on and has no open session, nobody can approve a new login. Turn it on only while a second device stays logged in. If a user is locked out anyway, an administrator can approve or deny the pending request, or switch 2FA off for that user (see Reversals, reconciliation and the admin API below). The design is in ADR-0005.
- Roles are `user` and `admin`. A route protects itself with `requireUser(db, headers)` or `requireAdmin(db, headers)` from `src/http/auth.js`; the check is always on the server.
## Transfers (FR-2, FR-3)

- `POST /transfers` needs a login (`Authorization: Bearer <token>`) and an `Idempotency-Key` header: a random value, for example a UUID, made once for each transfer the user means to make. A missing key gives 400.
- The sender must be one of the logged-in user's own wallets (403 otherwise). The receiver is any user wallet, found by its account number.
- A repeat with the same key and the same body returns the stored answer and moves no money. The same key with a different sender, receiver, amount or note gives 409. Spaces and field order in the JSON do not matter.
- Refused transfers (amount not a positive whole number, same wallet, different currency, not enough money, unknown wallet) change nothing and store no key, so the client can fix the problem and retry with the same key.
- A transfer runs in one `BEGIN IMMEDIATE` transaction (ADR-0002): the balance check, the transaction row, one DEBIT and one CREDIT entry of equal amount, both balances and the key are saved together or not at all. If the database stays locked for more than 5 seconds the answer is 503, and the client can retry with the same key.
- Try it: log in, then send `POST /transfers` with the header `Idempotency-Key: 7c9e6679-7425-40de-944b-e07fc1f90ae7` and the body `{"from_account_number":"<yours>","to_account_number":"<theirs>","amount_minor":500,"note":"lunch"}`. Send it again and you get the same answer and no second transfer.

## Reversals, reconciliation and the admin API (FR-4, FR-5, FR-9)

All of these need a login with the `admin` role. No login gives 401 and a normal user gives 403; the check is made on the server (NFR-9).

- **Reversal (FR-4).** `POST /transfers/:id/reverse` writes a NEW transaction of type `reversal` that points at the original (`reverses_id`): a DEBIT on the original receiver and a CREDIT on the original sender. The original rows are never changed. A transfer can be reversed once (second try: 409 `ALREADY_REVERSED`), and only while the receiver still holds the money (otherwise 422 `INSUFFICIENT_FUNDS` and nothing changes). Funding, reversals and unknown ids give 404. It runs in one `BEGIN IMMEDIATE` transaction, so two administrators acting at the same time give one reversal and one 409.
- **Reconciliation (FR-5).** `GET /admin/reconcile` reads the ledger and reports `status` (`PASS` or `FAIL`), the `totals` it checked, `wallet_mismatches` (every wallet whose stored balance differs from credits minus debits) and `unbalanced_transactions`. It never repairs anything. Run it after any suspicious event; it should always say PASS.
- **Lists (FR-9.1, FR-9.3).** Users, wallets, transactions and the audit log, each with optional filters. Users and wallets are listed oldest first and paged with `after_id`; transactions and the audit log are listed newest first and paged with `before_id`. The answer holds `next_after_id` or `next_before_id`, which is `null` on the last page. Password hashes are never returned.
- **Pending login requests (FR-9.2).** An administrator sees all pending requests and can approve or deny one. A request that has expired cannot be decided (409).
- **Funding (FR-1.4).** A wallet starts at zero. `POST /admin/wallets/:id/fund` (or `initial_funding_minor` when an administrator creates a wallet) debits the system wallet of the currency and credits the user's wallet in one ledger transaction of type `initial_funding`, so the total across all wallets stays zero. It is audited as `ADMIN_WALLET_FUNDED`. A normal user can never fund a wallet.
- **2FA reset.** `POST /admin/users/:id/disable-two-factor` turns 2FA off for a user, so someone who turned it on and has no open session can log in again.
- **No balance editing (FR-9.4).** No route changes a balance. Money moves only through ledger transactions: transfers, reversals and initial funding.
- **Audit (FR-9.5).** Every admin action that changes something is written to `audit_log` with the administrator as actor: `TRANSFER_REVERSED`, `ADMIN_RECONCILE`, `ADMIN_LOGIN_APPROVED`, `ADMIN_LOGIN_DENIED`, `ADMIN_2FA_DISABLED`, `ADMIN_WALLET_FUNDED`, `ADMIN_WALLET_CREATED` and `ADMIN_USER_CREATED`. Reading a list is not recorded.

## Balance, history, statement and notifications (FR-8, FR-10)

- **Own data only (FR-8.3, NFR-10).** The `/me/...` and `/notifications` routes take the user from the login session, never from the request. Another user's wallet or notification gives the same 404 as one that does not exist.
- **Balance (FR-8.1).** `balance_minor` is the stored balance and `ledger_balance_minor` is the sum of the wallet's ledger entries (credits minus debits). `verified` is `true` when they are equal. If it is ever `false`, tell an administrator, who can run `GET /admin/reconcile`.
- **History (FR-8.2).** Read-only entries, newest first, paged with `before_id` and `next_before_id`. Each entry shows `direction` (`DEBIT` or `CREDIT`), `amount_minor`, `currency`, the date (`created_at`), the `status` and the `other_party` (account number and name). `status` is `COMPLETED`, `REVERSED` (a transfer that an administrator reversed) or `REVERSAL` (the entry that reversed it).
- **Statement (FR-8.4).** `GET /me/wallets/:id/statement.csv` downloads every entry of the wallet (up to 10,000), newest first, with a header line. Amounts are positive minor units and the `direction` column tells debit from credit. A name or note that starts with `=`, `+`, `-` or `@` gets a leading apostrophe, so a spreadsheet cannot run it as a formula.
- **Notifications (FR-10).** After a successful transfer the sender (`TRANSFER_SENT`) and the receiver (`TRANSFER_RECEIVED`) are notified, in the same database transaction as the money, so a transfer that rolls back leaves no notification. After a refused transfer (not enough money, same wallet, other currency, unknown wallet, receiver limit) only the user who started it gets a `TRANSFER_FAILED` notification. Sending the same request again with the same key does not notify twice. Texts hold only amounts, account numbers and transfer ids, never a password, a hash or a token (FR-10.3). The login approval request of FR-7 is also a notification (`LOGIN_REQUEST`).
- **Older routes.** `POST /users`, `GET /users`, `GET /users/:id`, `GET /wallets`, `GET /wallets/:id` and `GET /wallets/:id/ledger` are for administrators only. The pages use the `/me/...` routes instead.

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
| `scripts/` | Command-line tools (`create-admin.js`, `simulate-transfer.js`) |
| `src/services/` | Database logic for each feature (users, wallets, system wallets, auth, transfers, reversals, reconciliation, admin lists, history, notifications) |
| `migrations/` | Database schema, one numbered file per change |
| `test/` | Tests (`node --test`), using an in-memory database |
| `test-support/` | Helpers shared by tests (fresh test database, insert helpers, logged-in test accounts, the worker used by the concurrency tests) |

## Conventions

- Money is always an integer in minor units (paise or cents).
- The ledger is append-only: database triggers block UPDATE and DELETE on `ledger_entries` and `transactions`.
- Every error response has the shape `{ "error": { "code": "...", "message": "..." } }`.
- To change the schema, add a new migration file (for example `002_...sql`). Never edit one that has already been merged.
