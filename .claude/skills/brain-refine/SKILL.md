---
name: brain-refine
description: Use to tidy the second brain: move finished notes out of brain/inbox into the right PARA folder, fix links and the index, and log the refinement.
---

# brain-refine (SK-3)

Keeps the brain organised. A note in `brain/inbox/` is unfinished; refining it makes it findable. Folder meanings are in `brain/index.md` (PARA) and the note shape is in [[requirements-traceability]]. Example of a finished note: [[sqlite-wal-and-write-locking]].

## Steps

1. List the notes in `brain/inbox/` and pick one to refine.
2. Check the note against the template: frontmatter complete, a `## Summary`, key points, how it applies, related notes, sources. Improve unclear sentences and cut repetition.
3. Set `status: reviewed` when another member has read it.
4. Move the file to the right folder with `git mv`:
   - `projects/` for work with a deadline
   - `areas/` for ongoing responsibilities
   - `resources/` for research and decisions
   - `archive/` for notes that are no longer used
5. Add the note to the right table in `brain/index.md` (note, type, author, topic).
6. Link it from related notes, and check each `[[wikilink]]` points to a note that exists.
7. Add one row to `brain/log.md` starting with `Refined ...`.
8. Run `node scripts/check-brain.mjs`.

## Report back

Say which notes moved where and which links or index rows you changed.
