## Why

`per-resource-access` (merged, not archived, and amended by `per-resource-access-corrections`) stores a dashboard's owner as `owner_id` alone. The id spaces of the principals are not disjoint: a user id comes from an OIDC `sub`, which is arbitrary text and can equal `static` or the id of an API token. Matching the owner by id alone would give that person the owner's rights. The owner approved storing the kind beside the id and checking the grant levels in the store.

## What Changes

- `resource-access` (`MODIFIED`, whole requirements): "Resources are open or restricted and carry grants" (`dashboards.owner_kind` `user|token|static` with a `CHECK`, both columns set or both NULL, the owner matched by kind and id, the backfill rule, the level checks of both grant tables, two scenarios) and "Migration changes nothing that is visible" (the backfill of both columns, the level checks, the fixture test covers an unknown actor kind).
- No code in this change; the migration `0017_resource_access.sql` of slice 1a implements it. Matching by kind and id is for the routes of slice 1b.

## Capabilities

### Modified Capabilities

- `resource-access` (from `per-resource-access` and `per-resource-access-corrections`, not yet archived): the two requirements named above, each whole.
