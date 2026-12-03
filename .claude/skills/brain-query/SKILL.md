---
name: brain-query
description: Use before building or reviewing a feature, to find what the team already knows in the second brain, cite those notes in your work, and log the query.
---

# brain-query (SK-3)

Search the brain before you build, so the team does not repeat research or break a decision. Start from `brain/index.md`. Good first notes: [[double-entry-bookkeeping]], [[integer-minor-units]], [[idempotency-keys]], [[session-management]].

## Steps

1. State the topic and the requirement IDs you are working on (for example FR-4, FR-5).
2. Read `brain/index.md` and pick the notes that match. Search the folder for key words, for example `grep -ril "reversal" brain`.
3. Read the matching notes. Use what they say, and do not contradict a `decision` note without writing a new one.
4. Name the notes you used in the PR description and, where it helps, in the code comments or the ADR.
5. Add one row to `brain/log.md`: date, member, `Queried notes while ...`, and the notes you used. Every code PR needs this row.
6. Run `node scripts/check-brain.mjs`.

## Report back

List the notes used and what each one told you. If nothing matched, say so and suggest running brain-ingest after the work.
