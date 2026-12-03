---
name: brain-ingest
description: Use when you have new knowledge to save in the second brain: a source you read, a decision, or a significant AI session. It writes a new note in brain/inbox and logs it.
---

# brain-ingest (SK-3)

Turns something learned into a note the whole team can find. Rules for the brain are in [[requirements-traceability]] and `brain/index.md`; the shape of a note is `brain/resources/note-template.md`. A worked example is [[idempotency-keys]].

## Steps

1. Pick the type: `research`, `decision`, `ai-session` or `review`.
2. Copy `brain/resources/note-template.md` to `brain/inbox/<short-topic>.md`. The file name is lowercase with hyphens.
3. Fill the frontmatter: `title`, `type`, `author` (Member 1 to 4), `date`, `requirements` (for example `[FR-2]`) and `status: draft`.
4. Write `## Summary` (two or three sentences in your own words), `## Key points`, `## How it applies to our project`, `## Related` and `## Sources`.
5. In `## Related` add at least one `[[wikilink]]` to an existing note. Every link must point to a note that exists.
6. Never paste secrets, tokens or long copied text. Write in your own words and give the source.
7. Add one row to the bottom of `brain/log.md`: date, member, `Ingested ...`, and the notes touched.
8. Run `node scripts/check-brain.mjs` and fix what it reports.

## Report back

Name the new file, its type and the log row you added.
