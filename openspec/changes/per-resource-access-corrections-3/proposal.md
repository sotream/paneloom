## Why

Finding `sources.ts:248` of the read-path review: `DELETE /api/v1/sources/{id}` lists every dashboard of the source in the `409 dashboards_changed` body, and the confirmed delete cascades to all of them. Once a dashboard can be hidden from the caller, the list and its count would leak hidden dashboards, and a caller would delete dashboards they cannot see. Today the route is `admin`, and an admin sees everything, so this is a guard that keeps the rule true if the route ever opens to another role.

## What Changes

- `sources-api` (`MODIFIED`, whole requirement): "Sources routes follow the access of the caller" gains the rule: when any dashboard of the source is hidden from the caller, `DELETE` answers a bare `409` `source_in_use` (no list, no count) and deletes nothing, with or without `dashboards=<N>`. An admin sees all dashboards, so for an admin nothing changes.
- Code is in slice 1d-ii (`DELETE /sources/{id}` in `api/sources.ts`).

## Capabilities

### Modified Capabilities

- `sources-api` (from `per-resource-access`, not yet archived): the requirement named above, whole.

## Accepted, stated here

- A bare `409 source_in_use` tells the caller that a hidden dashboard exists. Accepted as specified; `DELETE /sources/{id}` is admin-only today and an admin sees every dashboard.
- Copy for AI still includes the version request and edit-instruction texts. A `view` holder already reads them through `GET /dashboards/{id}/versions`, and they are the person's own words.
