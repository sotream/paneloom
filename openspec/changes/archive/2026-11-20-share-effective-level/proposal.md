## Why

The designer's Share dialog (`per-resource-access` screens 3.3) lists the grants of a dashboard with a level picker. The role is the ceiling of a grant (`levelOf`: a `viewer` never gets more than `view`), but the API does not say so: a grant of `edit` to a person whose role is `viewer` reads "Can edit" while it gives only `view`. The client cannot warn, because neither the grant list nor `GET /people` carries a role.

## What Changes

- `resource-access` (`ADDED`, "A grant shows what it gives"): every grant in `GET` and `POST /dashboards/{id}/grants` and `/sources/{id}/grants` carries `effectiveLevel`, the grant's level after the role ceiling, or `null` when it gives nothing.
- `resource-access` (`ADDED`, "The people directory carries the role"): `people` stores the role of a person's last sign-in; `GET /people` answers it as `role`.
- Migration `0018_people_role.sql`: `people.role text NULL`. No other table changes.

## Capabilities

### Modified Capabilities

- `resource-access`: the two requirements above, added.

## Accepted, stated here

- A person's role is the one of the last sign-in (or bearer JWT record), like `jobs.created_by_role`: a role changed at the provider shows after the next sign-in, as it takes effect. A person recorded before this change has `role: null` until they sign in again; their `effectiveLevel` is then `null`, which the client shows as unknown, not as "no access".
- A token's role is the current `api_tokens.role`; a revoked or expired token's grant has `effectiveLevel: null`.
- A group has no ceiling of its own (its members hold different roles): `effectiveLevel` equals `level`.
- `effectiveLevel` ignores the dashboard's `mode`: on an open dashboard the role decides and a `view` or `edit` grant adds nothing; the client knows the mode and the role.
- An editor learns the role of the people the picker lists. The role is not a credential and the picker is for editors and above already.
