# ADR-0004: Keep the traceability matrix in the repo

- Status: Accepted
- Date: 2026-11-27
- Deciders: Team Null Pointers
- Requirements: PR-1, PR-3

## Context

PR-3 requires a traceability matrix that links each requirement to its issue, pull request, test, skill and brain note. It is used to show that every requirement is built, tested and explained, and to see what a change affects. It has to stay correct while four people work in parallel.

## Decision

1. The matrix is one Markdown table in `docs/traceability.md`, with one row per requirement (FR-1 to FR-10 and the main NFR and TQ items).
2. Columns: requirement, summary, issue, PR, test, skill, brain note, status. Files are linked with relative paths so they open on GitHub.
3. Every PR updates the rows for the requirements it touches. The PR template already asks for requirement IDs, and the reviewer checks that the matrix row is updated.
4. The issue and PR numbers are filled in once GitHub has assigned them. Until then the cell holds a dash.
5. Status values are `Not started`, `Schema only`, `In progress` and `Done`. A row is `Done` only when it has at least one passing test.
6. Later we may add a CI check that every FR row names a test file that exists. This ADR does not require it.

## Alternatives considered

- A spreadsheet outside the repo: it drifts away from the code and cannot be reviewed in a pull request.
- GitHub Projects custom fields: not versioned with the code, and hard to export for the submission.
- Generating the matrix from annotations in code: more tooling than the project needs.

## Consequences

- Good: the matrix changes in the same PR as the code, so it is reviewed with it and has a history.
- Good: easy to export or print for the submission.
- Bad: it is maintained by hand, so it can fall behind. The reviewer check and the PR template are the safeguards.

## Brain notes

- [[requirements-traceability]]
