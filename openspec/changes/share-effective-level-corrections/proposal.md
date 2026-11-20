## Why

The designer's Share dialog (`per-resource-access` 3.3, her answer of 2026-11-20) needs two states that `share-effective-level` cannot express:
- **An unknown role, apart from no access.** Both are `effectiveLevel: null` today, so a person who has not signed in since the role was stored would read as "no access". She shows "unknown" with no caption instead.
- **The owner's real level.** The owner is not a grant row, so a demoted owner still reads as "Owner, manages". She shows "Limited to view by their role" on an open dashboard and "No access with their role" on a restricted one.

The owner chose a separate `limit` field over making `effectiveLevel` equal `level` for an unknown role, so the field never overstates access.

## What Changes

- `resource-access` (`MODIFIED`, "A grant shows what it gives", whole): a grant carries `limit` (`role`, `unknown_role`, `inactive`, or absent); `effectiveLevel` is unchanged.
- `resource-access` (`ADDED`, "The grant list names the owner's level"): `GET /dashboards/{id}/grants` carries `owner` with the owner's `role`, `effectiveLevel` (mode included, as a request) and `limit`.
- No migration: the data is in `people`, `api_tokens` and `dashboards`.

## Capabilities

### Modified Capabilities

- `resource-access`: the two requirements above. The modified one was added by `share-effective-level`, so this change is archived after it.

## Accepted, stated here

- A grant's `effectiveLevel` still ignores the mode, while the owner's counts it: the owner has no grant row, and the dialog needs the real state of the first line.
- The owner's `role` is shown to whoever may read the grant list (`manage` on the dashboard, or an admin), the same audience that already sees the grantees' roles in `GET /people`.
