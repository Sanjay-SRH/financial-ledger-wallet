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

To see the backend status on the welcome page, start the backend too (`cd backend && npm start`). In development Vite forwards every request that starts with `/api` to `http://localhost:3000`, so you do not need to deal with CORS. To use another backend address, set `VITE_BACKEND_URL` when you start the dev server.

## Folder layout

| Path | Purpose |
| --- | --- |
| `src/main.jsx` | Starts React |
| `src/App.jsx` | App shell; new pages are added here |
| `src/pages/` | One file per page (`Home.jsx` for now) |
| `src/api/client.js` | The only place that calls the backend. Turns `{ error: { code, message } }` into an `ApiError` and makes idempotency keys |
| `src/lib/money.js` | Converts between text like `123.45` and integer minor units. Test file next to it |
| `src/styles.css` | Global styles |

## Rules

- Money is always an integer in minor units. Use `parseToMinor` for user input and `formatMinor` for display. Never use `parseFloat`, `Number('12.34')` or `toFixed` for money.
- Call the backend only through `src/api/client.js`.
- Send a new `Idempotency-Key` (`newIdempotencyKey()`) for each transfer, and reuse it only when retrying that same transfer.
- Never put secrets in the frontend. Anything in the browser can be read by the user.
