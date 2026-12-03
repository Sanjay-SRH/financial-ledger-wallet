# Frontend

React (Vite) web client for the Financial Ledger & Digital Wallet.

## Requirements

- Node.js 22.12 or newer (check with `node -v`)

## Commands

Run these inside the `frontend/` folder.

| Command | What it does |
| --- | --- |
| `npm install` | Installs dependencies (use `npm ci` in CI) |
| `npm run dev` | Starts the app at http://localhost:5173 |
| `npm test` | Runs the unit tests |
| `npm run build` | Builds the production files into `dist/` |

To use the app, start the backend too (`cd backend && npm start`). In development Vite forwards every request that starts with `/api` to `http://localhost:3000`, so you do not need to deal with CORS. To use another backend address, set `VITE_BACKEND_URL` when you start the dev server.

## Pages

| Address | Page | Who |
| --- | --- | --- |
| `#/` | Welcome, with Register and Log in | Everyone |
| `#/register` | Create an account, shows the new account number (FR-6) | Visitors |
| `#/login` | Account number and password; with 2FA it waits for approval (FR-7) | Visitors |
| `#/dashboard` | Balance of each wallet and recent activity (FR-8.1) | Logged in |
| `#/transfer` | Send money with an Idempotency-Key (FR-2) | Logged in |
| `#/history` | Read-only list of debits and credits, with "Load more" and a CSV statement (FR-8.2, FR-8.4) | Logged in |
| `#/notifications` | Messages about transfers and logins, mark as read; the bell in the menu shows the unread number (FR-10.2) | Logged in |
| `#/security` | Two-factor switch and the login requests to approve or deny (FR-7.2) | Logged in |
| `#/admin` | Run the ledger reconciliation and see PASS or FAIL (FR-5) | Admins |
| `#/admin/users` | Search users, turn off a user's 2FA (FR-9.1) | Admins |
| `#/admin/wallets` | Search wallets, add money to a user wallet (FR-1.4, FR-9.1) | Admins |
| `#/admin/transactions` | Search transactions, reverse a transfer (FR-4, FR-9.1) | Admins |
| `#/admin/requests` | Login requests waiting for approval (FR-9.2) | Admins |
| `#/admin/audit` | Read-only audit log (FR-9.3) | Admins |

The address after `#` picks the page, so the built files work on any static host. A visitor who opens a private page is sent to the login page. The server checks every request again, so hiding a page here is a convenience, never the protection (NFR-9).

## Folder layout

| Path | Purpose |
| --- | --- |
| `src/main.jsx` | Starts React |
| `src/App.jsx` | Menu, and which page is shown for the address |
| `src/auth.jsx` | Who is logged in, and what happens when the session ends |
| `src/pages/` | One file per page, with its test next to it |
| `src/components/` | Small shared pieces (`Field`, `Alert`) |
| `src/api/client.js` | The only place that calls the backend. Turns `{ error: { code, message } }` into an `ApiError`, sends the session token, and makes idempotency keys |
| `src/lib/money.js` | Converts between text like `123.45` and integer minor units |
| `src/lib/errors.js` | Friendly texts for error codes |
| `src/lib/session.js` | Keeps the login in `sessionStorage` (the token is gone when the tab closes) |
| `src/lib/route.js` | The address-based router and the login guard |
| `src/test-setup.js`, `src/test-utils.jsx` | Shared test helpers |
| `src/styles.css` | Global styles |

## Rules

- Money is always an integer in minor units. Use `parseToMinor` for user input and `formatMinor` for display. Never use `parseFloat`, `Number('12.34')` or `toFixed` for money.
- Call the backend only through `src/api/client.js`.
- Send a new `Idempotency-Key` (`newIdempotencyKey()`) for each transfer, and reuse it only when retrying that same transfer.
- The session token lives in `sessionStorage` and is sent only in the `Authorization` header, never in an address. Pages never show passwords, hashes or tokens.
- Never put secrets in the frontend. Anything in the browser can be read by the user.
