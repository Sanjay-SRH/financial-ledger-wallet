---
title: Requirements traceability
type: research
author: Member 3
date: 2026-11-27
requirements: [PR-1, PR-3]
status: draft
---

# Requirements traceability

## Summary

Requirements traceability means being able to follow each requirement forwards to the work that builds and tests it, and backwards from any piece of work to the requirement that asked for it. A traceability matrix is the table that records those links. It shows what is missing (a requirement with no test) and what a change affects.

## Key points

- Forward traceability goes from a requirement to the design, code and tests. Backward traceability goes from a test or a pull request back to the requirement.
- A requirement with no test is untested. A test or PR with no requirement may be work nobody asked for. Both are easy to spot in a matrix.
- The matrix also supports impact analysis: when a requirement changes, the table lists what to re-check.
- Stable IDs (FR-2, TQ-4) are what make the links possible, so IDs must never be reused or renumbered.
- A matrix only helps if it is kept current. The cheapest way is to update it in the same pull request as the change.
- Keep it simple: one row per requirement and a few colummns. A big, detailed matrix is not updated and so goes wrong.

## How it applies to our project

- PR-3 asks for a matrix linking requirement, issue, PR, test, skill and brain note. It lives in `docs/traceability.md` (ADR-0004).
- Our pull request template already asks for the requirement IDs, and the reviewer checks that the matching matrix row is updated.
- The brain note column shows where the reasoning behind a requirement is written down, and the skill column shows which agent skill exercises it.
- Before the submission we check every FR row for a test and for a merged PR.

## Related

- [[immutable-ledger-and-reversals]]
- [[log]]