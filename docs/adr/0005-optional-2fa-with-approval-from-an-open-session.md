# ADR-0005: Optional 2FA with approval from an open session

- Status: Accepted
- Date: 2026-11-29
- Deciders: Team Null Pointers
- Requirements: FR-7, NFR-9, NFR-11

## Context

FR-7 asks for a login request that the user approves or denies in the app, with a 2-minute expiry and an audit entry for every failed, denied or expired login. An in-app notification can only be read by someone who is already logged in. The design has to say who approves, and whether 2FA applies to everyone.

## Decision

1. Login uses the account number of one of the user's wallets and the password. A wrong account number and a wrong password get the same answer.
2. 2FA is optional and per user (`users.two_factor_enabled`, default off). With it off, a correct password creates a session. With it on, it creates a `login_requests` row with status PENDING, a notification that holds no secret, and a poll token that only the browser that logged in has.
3. The user approves or denies from a session that is already open (`POST /auth/login-requests/:id/approve` or `/deny`). Only the owner of the request can decide it, and only while it is PENDING.
4. The browser that logged in polls with its poll token. When the request is APPROVED it receives the session once. A PENDING, DENIED or EXPIRED request never produces a session.
5. A request not answered within 2 minutes becomes EXPIRED when it is next read.
6. Session tokens are random, stored only as a SHA-256 hash, valid for 8 hours, and sent as `Authorization: Bearer <token>`. Passwords are stored only as a salted scrypt hash.
7. Failed, denied and expired logins are written to the append-only `audit_log`. After 5 failed logins for one account number in 10 minutes, further tries get 429.

## Alternatives considered

- A one-time code in the notification: the code is readable only after logging in, so the first login can never finish, and it puts a secret in a notification.
- Approval with only the poll token: whoever knows the password could approve their own request, so there is no second factor.
- Email or SMS codes: outside the SRS and need an external service.
- 2FA required for everyone: nobody could log in the first time, because no session would be open.
- Signed tokens (JWT) for sessions: cannot be cancelled before they expire, so logout and denial would not take effect at once.

## Consequences

- Good: approval needs a session that only the user holds, so the second factor is real.
- Good: logout, denial and expiry take effect immediately, because sessions live in the database.
- Bad: a user who turns 2FA on and has no open session cannot log in. The plan is an administrator action that turns 2FA off for a user, added with the admin API (FR-9, issue #21).
- Bad: the rate limit is per account number typed, not per network address.
- Bad: expiry is applied on read, so an unread request stays PENDING in the database.

## Brain notes

- [[decision-login-approval-with-open-session]]
- [[session-management]]
- [[password-hashing]]
