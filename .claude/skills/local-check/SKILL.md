---
name: local-check
description: Use before pushing a change to check the whole project on this computer: build the frontend, run the backend and frontend tests, start the server and call GET /health.
---

# local-check (SK-2)

One command that answers "is the project healthy on my machine?" Use it before every push and after pulling other people's work. It is the same set of checks CI runs, plus a real server start. Background: [[testing-concurrent-transfers]], [[sql-migrations]], [[requirements-traceability]].

## Steps

1. Make sure the dependencies are installed: `npm ci` in `backend` and in `frontend`. Use Node 22; Node 26 breaks better-sqlite3.
2. From the repo root run `node scripts/local-check.mjs`.
3. The script does this, in order:
   - `npm run build` in `frontend`
   - `npm test` in `backend`
   - `npm test` in `frontend`
   - starts `backend/src/server.js` on a free port with a temporary database, and calls `GET /health` (read-only) until it answers `ok`
   - stops the server and deletes the temporary database
4. Each step prints `PASS` or `FAIL`. A failed step shows the last lines of its output. The last line is `RESULT: PASS` or `RESULT: FAIL (step names)`.

## Report back

Give the result line and, for a failure, the step name and the error lines shown. Do not edit files to make a check pass without saying what you changed. Also run `node scripts/lint.mjs`, `node scripts/check-skills.mjs`, `node scripts/check-brain.mjs` and `node scripts/scan-secrets.mjs`, which CI runs too.
