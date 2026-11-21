## Why

Two changes modify the roles requirement "Permission table", and each was written without the other:

- `replace-csv-source` (archived) added the rows `PUT /sources/{id}/csv` and `POST /sources/{id}/csv/preview` and the scenario "Editor cannot replace a file". Its text is now the living requirement.
- `per-resource-access` (merged, not archived, 3 tasks open) modifies the requirement from the older text. It adds `POST /sources/test`, the sentence that the role is the ceiling and the first check, and `POST /sources/test` in the scenario "Editor cannot connect". It drops the two replace rows and the scenario "Editor cannot replace a file".

Archiving `per-resource-access` as it is would remove the replace rows from the table. `openspec validate --all --strict` already reports it:

> roles/spec.md: MODIFIED "Permission table" omits scenario(s) the current spec still has: "Editor cannot replace a file". The modified block has 4 scenarios; the current spec has 5 scenarios. It adds none.

## What Changes

- `roles` (`MODIFIED`, whole requirement): "Permission table" is the living text with the additions of `per-resource-access`: the `POST /sources/test` row, the sentence about the ceiling, and the scenario "Editor cannot connect" with `POST /sources/test`. It keeps the replace rows and all five scenarios.
- This change supersedes the version of "Permission table" in `per-resource-access`.
- No code. `PERMISSIONS` in `packages/backend/src/auth/roles.ts` already gives every row of this table the role the table names, including `POST /sources/test`, `PUT /sources/:id/csv` and `POST /sources/:id/csv/preview` (`admin`).

## Capabilities

### Modified Capabilities

- `roles`: "Permission table", whole.

## Archive order

Archive this change after `per-resource-access`.

`per-resource-access` cannot archive on its own: its "Permission table" drops the scenario "Editor cannot replace a file", and the archive refuses that. It has to be archived right before this change, with this change's text replacing its own. One way is to copy this change's "Permission table" into `per-resource-access`'s roles delta in the archive pull request, archive `per-resource-access`, then archive this change. This change has to merge after the archive pull request that archives `replace-csv-source`, because it is written from that text.
