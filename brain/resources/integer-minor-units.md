---
title: Storing Money as Integer Minor Units
type: research
author: Member 3
date: 2026-11-25
requirements: [NFR-7, NFR-12, TQ-1, TQ-6]
status: draft
---

# Storing Money as Integer Minor Units

## Summary

Money is stored as a whole number of the smallest unit of a currency (paise, cents), never as a decimal or floating-point number. Floating-point numbers cannot represent most decimal fractions exactly, so small rounding errors creep in and accumulate.

## Key points

- In JavaScript `0.1 + 0.2` gives `0.30000000000000004`. A ledger that must balance to the last paisa cannot tolerate that.
- A minor unit is the currency's smallest unit. Most currencies have 2 decimals (100 paisa = 1 rupee), some have 0 (JPY) or 3 (KWD). ISO 4217 lists this for each currency.
- SQLite `INTEGER` is a signed 64-bit integer. JavaScript numbers are exact for integers only upto `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991), so we cap amounts at that value and reject anything larger.
- Convert only at the edges: the API accepts and returns integer minor units, and the frontend formats them for display (for example 12345 as 123.45).
- Never divide money inside the backend. If a split is ever needed, the remainder must be assigned explicitly.

## How it applies to our project 

- Columns `balance_minor` and `amount_minor` are `INTEGER`, and `amount_minor` has `CHECK (amount_minor > 0)`.
- Input validation rejects negative, zero, fractional and non-numeric amounts, and values above the safe maximum (NFR-7).
- `scripts/lint.mjs` fails the build if `parseFloat` or `.toFixed` appears in `backend/src`.
- Planned: unit tests that add many small amounts and check the total is exact, which is the proof asked for in TQ-6.

## Related

- [[double-entry-bookkeeping]]
- [[immutable-ledger-and-reversals]]
- [[log]]