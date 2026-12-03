---
name: simulate-transfer
description: Use when you need to check by hand that transfers are safe on a running server: idempotent retries, two transfers at once, no money created or lost, and reconciliation PASS.
---

# simulate-transfer (SK-1)

Runs the money rules against a RUNNING API and prints PASS or FAIL for each check. Use it after a change to transfers, wallets, the ledger or reconciliation. It adds test users and a test transfer to the database, and the ledger cannot be erased, so use a test database, never real data.

Background: [[idempotency-keys]], [[testing-concurrent-transfers]], [[double-entry-bookkeeping]]. Requirements: FR-2, FR-3, FR-5, NFR-4.

## Steps

1. Start the API on a test database, in a second terminal: `cd backend`, then `DB_PATH=./data/sim.db npm start` (on Windows PowerShell: `$env:DB_PATH="./data/sim.db"; npm start`).
2. Create an administrator for it once, the password comes from the environment and is never printed: `ADMIN_NAME=Admin ADMIN_EMAIL=admin@example.com ADMIN_MOBILE=9876543210 ADMIN_PASSWORD=<password> DB_PATH=./data/sim.db npm run create-admin`. Note the account number it prints.
3. Run the simulation: `API_URL=http://localhost:3000 ADMIN_ACCOUNT=<account number> ADMIN_PASSWORD=<password> npm run simulate-transfer`.
4. The script does this, in order:
   - makes two new test wallets A and B and funds A with 1000.00 as the administrator
   - records both balances
   - sends 100.00 from A to B with an Idempotency-Key
   - sends the same request again and checks it returns the same transfer and moves no money twice
   - sends the same key with another amount and checks it is refused
   - fires two transfers of 600.00 at the same time and checks exactly one succeeds
   - checks the total of A and B is still 1000.00 and no balance is negative
   - calls the reconciliation and checks it reports PASS
5. Read the summary line (for example `A 1000.00 -> 300.00, B 0.00 -> 700.00`) and the last line `RESULT: PASS` or `RESULT: FAIL`.

## Report back

Say which checks passed or failed and quote the final balances. If any check failed, do not try to fix the data: reconciliation is the evidence, so show its output and stop. The account must not use two-factor login, because the script cannot approve a login request.
