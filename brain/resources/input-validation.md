---
title: Input validation for the API
type: research
author: Member 1
date: 2026-11-28
requirements: [NFR-7, NFR-11, TQ-4, FR-2]
status: draft
---

# Input validation for the API

## Summary

Everything that arrives in a request is untrusted: the body, the URL parts, the query string and the headers. The API checks the type, range and format of each value before using it, and rejects anything wrong with a clear error instead of trying to fix it.

## Key points

- Validate at the edge, before the data reaches the database or the business code. A request that fails validation changes nothing.
- Prefer an allow-list: describe what a valid value looks like, and reject everything else. A block-list of bad values always misses something.
- Check the type (an amount must be a whole number, not text or a decimal), the range (greater than zero and at most the safe integer limit) and the format (a currency is three uppercase letters, an ID is a positive integer).
- Reject, don't repair. Do not round `10.5` to `10` or turn `"5"` into `5`.
- Use parameterized SQL only. Values are passed as parameters and never joined into the SQL text, which is what prevents SQL injection.
- Return one standard error shape, `{ error: { code, message } }`, with a status code that matches the problem (400 for bad input). Error messages must not leak internal details or secrets.
- Validation is not the same as authorization. A valid request from the wrong user must still be refused.

## How it applies to our project

- NFR-7: all API parameters are validated, and negative, zero and non-integer amounts are rejected.
- NFR-11: parameterized SQL only. `better-sqlite3` supports this through `prepare()` with `?` placeholders.
- FR-2.5: non-positive amounts, equal sender and receiver, and a currency mismatch are rejected and change nothing.
- TQ-4: negative tests cover bad amounts, malformed IDs and bad idempotency payloads.
- The frontend also checks input (for example `parseToMinor`) to help the user, but the backend never relies on it.

## Related

- [[integer-minor-units]]
- [[idempotency-keys]]
- [[wallet-and-account-design]]
- [[log]]

## Sources

- OWASP Input Validation Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html
- OWASP SQL Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- better-sqlite3 API, `prepare()`: https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md
