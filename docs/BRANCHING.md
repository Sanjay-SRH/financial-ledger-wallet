# Branching Strategy and Pull Request Rules

## Branches

- `main` is always working. Nobody pushes to it directly.
- Create one branch per task, from the latest `main`:
    - `feature/<topic>` for mew functionality, for example `feature/transfer-endpoint`
    - `fix/<topic>` for bug fixes
    - `docs/<topic>` for documentation and brain notes
- Delete the branch after it is merged.

## Daily routine

1. `git checkout main && git pull`
2. `git checkout -b feature/<topic`
3. Make small commits with clear messages, for example `Add idempotency key hashing`.
4. Before pushing, run `git pull --rebase origin main` to pick up other people's work.
5. `git push -u origin feature/<topic>` and open a pull request.

## Pull requests

- Link the Github issue the PR closes (for example `Closes #12`) and name the requirement IDs (for example FR-2).
- At least one member who is **not** the author must review and approve.
- CI must pass before merging.
- Keep PRs small, ideally merged within one or two days.
- The author fills in the PR template, including the AI usage check.
- Merge with "Squash and merge" or "Merge commit". Never force-push to `main`.

## Review rotation

Member 1 reviews Member 2, Member 2 reviews Member 3, Member 3 reviews Member 4, Member 4 reviews Member 1. Documentation, skill and brain-note changes are cross-reviewed the same way, so everyone sees the whole system.

## Releases

Tag releases as `vMAJOR.MINOR.PATCH` and record them in `CHANGELOG.md`.
