---
title: Session management and login approval
type: research
author: Member 4
date: 2026-11-28
requirements: [FR-7, NFR-9, NFR-10]
status: draft
---

# Session management and login approval

## Summary

After a user logs in, the server gives the browser a random session token and recognises it on every later request. Every protected endpoint must check the token and the user's role on the server, because the browser can be changed by anyone. Our optional 2FA adds a step: a correct password only creates a pending login request, and the session starts when the user approves it.

## Key points

- A session identifier must be long, random and unpredictable. It is just a lookup key, with no meaning of its own.
- Two common designs: a server-side session (a table of tokens, easy to cancel) or a signed token such as a JWT (nothing to store, but hard to cancel before it expires). A server-side table suits us because we already have a database and need logout and denial to take effect straight away.
- If the token is kept in a cookie, set `HttpOnly` (scripts cannot read it), `Secure` (HTTPS only) and `SameSite` (limits sending it from other sites).
- Store only a hash of the token in the database, so a database leak does not hand out working sessions.
- Sessions expire. Logout deletes the session on the server.
- Authentication says who the caller is. Authorization says what they may do. Both are checked on the server for every request, for example the admin role on admin endpoints (NFR-9) and ownership of a wallet (NFR-10).
- Rate limit login attempts and do not reveal whether the email or the password was wrong.

## How it applies to our project

- Login with 2FA (FR-7, optional): correct credentials create a login request with status PENDING and an in-app notification. The user approves or denies it. Only approval creates a session.
- A pending, denied or expired login request must never produce a session. Tests cover each case.
- Every protected route reads the session, finds the user and role, and rejects the request with 401 (no valid session) or 403 (not allowed).
- Users can see only their own wallets and ledger entries, checked in the query and not only in the UI (NFR-10).
- If FR-7 is dropped as an optional feature, the same session mechanism still works for a plain login.

## Related

- [[password-hashing]]
- [[in-app-notifications]]
- [[input-validation]]
- [[log]]

## Sources

- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- MDN, Set-Cookie header: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
