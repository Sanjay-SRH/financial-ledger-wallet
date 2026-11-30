---
title: Decision: login with optional 2FA approved from an open session
type: decision
author: Member 4
date: 2026-11-29
requirements: [FR-7, NFR-9, NFR-11]
status: draft
---

# Decision: login with optional 2FA approved from an open session

## Summary

Users log in with the account number of one of their wallets and a password. 2FA is optional and off by default. When it is on, a correct password creates a PENDING login request, and the user approves it from a session that is already open, for example on another device. This note explains why, and what it costs. It is cited by ADR-0005.

## Context

The SRS (FR-7) says correct credentials create a login request, the user gets an in-app notification to approve or deny it, approval starts a session, and an unanswered request expires after 2 minutes. An in-app notification can only be read by a user who is already logged in, so the approval cannot come from a notification that a logged-out user is waiting for. We had to decide who approves, and whether 2FA is required.

## Options

- Approve from an open session of the same user (chosen). It works like a real second device, and the approval is checked by a session token.
- Put a one-time code in the notification. The code would be readable only by a logged-in user, so the first login could never finish, and it puts a secret into a notification, which goes against the spirit of FR-10.3.
- Approve with only the poll token that the login page received. Anyone who has the password could then approve their own request, so it would be no second factor.
- Email or SMS codes. These are outside the SRS and need an outside service.
- Make 2FA required for everyone. Nobody could ever log in the first time, because no session would be open.

## Decision

- Login uses the account number of one of the user's wallets and the password (SRS 4.7). A wrong account number and a wrong password give the same 401 answer, and an unknown account does the same amount of hashing work, so timing does not reveal which accounts exist.
- 2FA is a per-user switch (`two_factor_enabled`), off by default. Off: a correct password returns a session. On: a PENDING request, a notification without any secret, and a poll token that only the browser that logged in holds.
- The user approves or denies from a session that is already open. The session is handed to the original browser once, when it polls with its poll token.
- A request that is not answered within 2 minutes is EXPIRED. This is applied when the request is next read, not by a timer.
- Sessions are random 32-byte tokens, stored only as a SHA-256 hash, valid for 8 hours, sent as a Bearer header. A server-side table lets logout and denial take effect at once, which a signed token (JWT) cannot do.
- Failed, denied and expired logins go to an append-only audit log (FR-7.4). After 5 failed logins for the same account number in 10 minutes, the next tries get 429 (NFR-11).
- Roles are `user` and `admin`, checked on the server by `requireAdmin` (NFR-9).

## Consequences

- Good: the second factor is real, because approval needs a session that only the user holds.
- Good: nothing secret is stored in a notification or returned in a response.
- Bad: a user who turns 2FA on and then has no open session cannot log in, because nobody can approve the request. The planned fix is an administrator action that turns 2FA off for a user, added with the admin API (FR-9, issue #21). Until then, turn 2FA on only while a second device stays logged in.
- Bad: the rate limit counts attempts per account number typed, not per network address.
- Bad: expiry happens on read, so an unread request stays PENDING in the database until someone looks at it.

## Related

- [[session-management]]
- [[password-hashing]]
- [[in-app-notifications]]
- [[log]]
- Issue: #23

## Sources

- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
