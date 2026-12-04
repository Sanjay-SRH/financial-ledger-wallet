# User guide

How to run Ledger Wallet and use every page. Part 1 is for the person who sets it up, part 2 for users, part 3 for administrators, part 4 for developers and testers.

## 1. Set up and start

You need Node.js 22 or newer (Node 22 LTS is the safe choice; very new versions can break the database package).

1. Backend, in one terminal:
   ```
   cd backend
   npm ci
   npm start
   ```
   It listens on http://localhost:3000 and keeps its data in `backend/data/ledger.db`. Set `PORT` or `DB_PATH` to change that.
2. Create the first administrator once. There is no web page for this on purpose. Set the values first, the password is never printed:
   - macOS or Linux: `ADMIN_NAME="Admin" ADMIN_EMAIL=admin@example.com ADMIN_MOBILE=9876543210 ADMIN_PASSWORD=your-password npm run create-admin`
   - Windows PowerShell: set `$env:ADMIN_NAME`, `$env:ADMIN_EMAIL`, `$env:ADMIN_MOBILE` and `$env:ADMIN_PASSWORD`, then run `npm run create-admin`

   It prints the administrator's account number. Write it down, you log in with it.
3. Frontend, in a second terminal:
   ```
   cd frontend
   npm ci
   npm run dev
   ```
   Open http://localhost:5173. The frontend sends its requests to the backend on port 3000. If your backend is elsewhere, set `VITE_BACKEND_URL` before `npm run dev`.

## 2. For users

### Create an account

1. Open the start page and click **Register**.
2. Fill in your full name, email, mobile number (10 to 15 digits), a password (at least 8 characters) and the currency of your first wallet (INR, USD, EUR or GBP).
3. Click the register button. The next screen shows your **account number**. Write it down: you log in with this number and your password, not with your email.

A new wallet starts at zero. An administrator adds money to it (see part 3).

### Log in and log out

1. Click **Log in**, type your account number and password.
2. After 5 wrong passwords within 10 minutes from the same device or network, logins from there are refused for a few minutes. Someone else typing wrong passwords for your account number from another place does not lock you out.
3. A session lasts 8 hours, then you are asked to log in again. **Log out** in the menu ends it at once.

### Dashboard

Shows each of your wallets with its account number, currency, balance (next to the sum of its ledger entries, which must match) and your 5 latest entries. Amounts are exact, there is no rounding.

### Send money

1. Open **Send money**.
2. Choose the wallet to send **From**, type the **Receiver account number** and the **Amount**, for example `125.50`. Add a note if you like (up to 200 characters).
3. Click **Send**. A green message shows the amount and the transaction number.

Rules the app enforces:
- Both wallets must use the same currency.
- You cannot send to your own wallet, and not more than your balance.
- If the connection breaks while sending, click **Send** again with nothing changed. The app uses the same request key, so the money moves **once**, never twice. If you change anything, it counts as a new transfer.
- A transfer cannot be edited or deleted. If one was a mistake, ask an administrator to reverse it (a reversal is a new transaction, the old one stays visible).

### History and statement

**History** lists the debits and credits of one wallet, newest first, with the date, type, other party, status and amount. Use **Load more** for older entries. **Download CSV statement** saves a CSV file you can open in a spreadsheet. History is read-only.

### Notifications

The **Notifications** link in the menu shows how many are unread, and refreshes by itself every 15 seconds. You are told when a transfer is sent, received or fails, and when a login request needs your answer. On the page you can show only unread ones, mark one as read, or mark all as read. They are never deleted.

### Security: two-factor login

On **Security** you can turn two-factor login on or off.
- When it is on, a new login does not get in at once. It shows "Waiting for approval", and someone who is already logged in must open **Security** and press **Approve** (or **Deny**). An unanswered request expires after 2 minutes.
- Keep one session open before you turn it on, or you can lock yourself out. If that happens, ask an administrator to turn two-factor off for you.
- Approve only logins you started yourself.

## 3. For administrators

Administrators see an **Admin** link in the menu and land on the console after login. A normal user who types an admin address is sent to their dashboard, and the server refuses admin requests from them as well.

| Page | What you can do |
| --- | --- |
| Reconcile | Click **Run reconciliation**. PASS means every wallet balance equals the sum of its ledger entries and credits equal debits. FAIL lists each wallet and transaction that does not match. |
| Users | Search by name or email, filter by role. **Turn off 2FA** for a user who is locked out (asks "Are you sure?" first). |
| Wallets | Search by currency, kind or account number. **Add money** puts money in a user's wallet as a ledger transaction from the system wallet. |
| Transactions | Search by type or account number. **Reverse** a transfer with a reason: it creates a new reversal transaction and marks the original as reversed. It fails if the receiver no longer has the money, and a transfer can be reversed only once. |
| Login requests | Pending two-factor logins from all users. Approve only after you have checked it is really that person. |
| Audit log | A read-only list of every important event (logins, funding, reversals, reconciliation). Filter by event. Entries cannot be changed or removed. |

Every admin action is written to the audit log with who did it.

## 4. For developers and testers

- Run all checks: `node scripts/local-check.mjs` (build, both test suites, server start, `GET /health`).
- Check the money rules on a running server: `cd backend && npm run simulate-transfer` (needs an administrator, see `.claude/skills/simulate-transfer/SKILL.md`).
- API reference and the rules for each endpoint: `backend/README.md`. Decisions: `docs/adr/`. Requirements and tests: `docs/traceability.md`.
- Agent skills: `.claude/skills/`.

## 5. Problems

| What you see | What to do |
| --- | --- |
| "Cannot reach the server" | Start the backend (`npm start` in `backend`) and check it is on port 3000. |
| "The account number or password is wrong" | Log in with the account number from registration, not the email. |
| "Too many failed logins" | Wait a few minutes. |
| "Your balance is too low" | Ask an administrator to add money, or send a smaller amount. |
| Stuck on "Waiting for approval" | Approve it from **Security** in a session that is already open, or ask an administrator to turn 2FA off for you. |
| `npm ci` fails on the database package | Use Node 22 LTS. |
