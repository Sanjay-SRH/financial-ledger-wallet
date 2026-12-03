# Continuous Integration

GitHub Actions runs `.github/workflows/ci.yml` on every pull request and on every push to `main`. A PR is not merged until all three jobs are green.

## Jobs

| Job | What it checks | Run it yourself |
| --- | --- | --- |
| Backend (lint and tests) | Syntax of every JS file, project rules (no `.only`, no `debugger`, no `parseFloat`/`toFixed` in `backend/src`), then `npm ci` and `npm test` | `node scripts/lint.mjs` then `cd backend && npm test` |
| Skills and brain validation | Every `SKILL.md` has a valid name, description, steps and a brain citation. Every brain note has frontmatter, a Summary, links, and no broken `[[wikilinks]]` | `node scripts/check-skills.mjs` and `node scripts/check-brain.mjs` |
| Secret scan | No keys, tokens, private keys, hard-coded passwords or committed `.env` files | `node scripts/scan-secrets.mjs` |

Run the scripts from the repo root. They need Node 22 or newer and nothing else installed.

## Agent skills

The skills live in `.claude/skills/`: `simulate-transfer`, `local-check`, `brain-ingest`, `brain-refine` and `brain-query`. `node scripts/local-check.mjs` runs the build, both test suites and a real server start in one go.

## Before you open a PR

```
node scripts/lint.mjs
node scripts/check-skills.mjs
node scripts/check-brain.mjs
node scripts/scan-secrets.mjs
cd backend && npm test
```

## If a check fails

1. Open the failed job in the PR's Checks tab and read the red lines. Each problem names the file and line.
2. Fix it on your branch, commit and push. CI runs again by itself.
3. A dummy value in a test that trips the secret scan can end with `// secret-scan:allow`. Never use this for a real secret. If a real secret was pushed, tell the team, rotate it, and do not just delete the line.

## Brain note rules (checked by CI)

- Frontmatter has `title`, `type`, `author`, `date`, `status`.
- `type` is `research`, `decision`, `ai-session` or `review`. `status` is `draft`, `reviewed` or `final`.
- `author` is `Member 1` to `Member 4`. `date` is `YYYY-MM-DD`.
- The note has a `## Summary` section and at least one `[[wikilink]]` to another note.
- Every `[[wikilink]]` points to a note that exists.

## SKILL.md rules (checked by CI)

- Lives at `<folder>/<skill-name>/SKILL.md`, for example `.claude/skills/simulate-transfer/SKILL.md`.
- Frontmatter `name` equals the folder name (lowercase, hyphens). `description` says when to use the skill.
- The body has the steps, and cites a brain note such as `[[idempotency-research]]`.
