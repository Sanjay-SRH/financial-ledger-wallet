---
title: Testing concurrent transfers
type: research
author: Member 2
date: 2026-11-26
requirements: [FR-3, TQ-2, TQ-4, NFR-4]
status: draft
---

# Testing concurrent transfers

## Summary

A concurrency bug only shows up when two operations overlap, so a normal test that runs transfers one after another cannot find it. To test FR-3 we need several connections (or processes) that hit the same database file at the same time, and then we check the final balances against what the rules allow.

## Key points

- The bug to catch is a lost update or double spend: two transfers both read the same balance, both pass the check, and the wallet is overdrawn.
- An in-memory database belongs to one connection, so it cannot be shared. Concurrency tests must use a temporary database file and open one connection per simulated client.
- A good test has a known answer. Example: a wallet holds 1,000 minor units and 10 transfers of 300 are fired at once. Exactly 3 can succeed, 7 must fail with insufficient funds, and the wallet ends at 100.
- Check invariants, not only the result of each call: the balance is never negative, the sum of all balances is unchanged (except for funding), and the ledger entries add up to the balances.
- To make operations really overlap, start the clients from worker threads or child processes and release them together. A simple loop in one thread proves little.
- Run the test several times, because a race may not appear on every run. A test that passes by luck is not proof.
- The same test can be run as a manual check by the simulate-transfer skill.

## How it applies to our project

- TQ-4 asks for concurrent-transfer negative tests, and TQ-2 asks for integration tests with rollback on failure.
- The test opens several connections to one temporary file, fires N transfers from the same wallet, and asserts the exact number of successes and the final balance (FR-3.3).
- After each run, the reconciliation check (FR-5) must pass, which supports NFR-4.
- The behaviour being tested is the one decided in ADR-0002.

## Related

- [[sqlite-wal-and-write-locking]]
- [[idempotency-keys]]
- [[log]]

## Sources

- Node.js, `worker_threads`: https://nodejs.org/api/worker_threads.html
- Node.js, test runner: https://nodejs.org/api/test.html
- SQLite, Write-Ahead Logging: https://www.sqlite.org/wal.html
