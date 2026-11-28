---
title: Password hashing and storage
type: research
author: Member 4
date: 2026-11-28
requirements: [FR-6, FR-7, NFR-8]
status: draft
---

# Password hashing and storage

## Summary

A password is never stored. We store the result of a slow, salted hash made for passwords, so that a stolen database does not reveal the passwords. At login we hash what the user typed with the same salt and compare the results.

## Key points

- Encryption can be reversed and a plain fast hash (such as SHA-256) can be guessed billions of times per second. A password hash is deliberately slow and uses memory, which makes guessing expensive.
- Every password gets its own random salt, so two users with the same password get different hashes and ready-made lookup tables are useless.
- The usual choices are Argon2id, scrypt and bcrypt. OWASP's Password Storage Cheat Sheet ranks Argon2id first, then scrypt, then bcrypt, and lists the minimum settings. We follow the current values in that sheet.
- Node.js has scrypt built in (`crypto.scrypt`), with no extra package and no native build step. Argon2 and bcrypt need an extra package. Some of these use native code, which matters because our `backend/.npmrc` sets `ignore-scripts=true`.
- Store the algorithm, its settings and the salt together with the hash in one string, so the settings can be raised later and old hashes still verify.
- Compare hashes with `crypto.timingSafeEqual`, not `===`, so the comparison time does not leak information.
- Never log a password or a hash, and never return the hash from the API (FR-10.3 also forbids it in notifications).
- Failed logins should get the same message whether the email or the password was wrong, and repeated attempts should be rate limited (NFR-11).

## How it applies to our project

- The `users` table keeps `password_hash` and `role` (migration for login and roles, FR-7).
- Registration (FR-6) hashes the password before the INSERT. Login (FR-7) verifies it before a login request is created.
- Before choosing a library we check that it installs with `npm ci` under our `.npmrc`. If it cannot, the built-in scrypt is the safe default.
- Tests check that the stored value is not the password, that two users with the same password get different hashes, and that a wrong password is rejected.
- Real secrets never go into the repository. The secret scan in CI helps catch a mistake.

## Related

- [[session-management]]
- [[input-validation]]
- [[log]]

## Sources

- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- Node.js, `crypto.scrypt()`: https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback
- Node.js, `crypto.timingSafeEqual()`: https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b
