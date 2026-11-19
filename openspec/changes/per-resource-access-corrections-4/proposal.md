## Why

The Dashboards page cannot tell which cards the caller may change: a list row carries no level, so an editor with only `view` on a restricted dashboard is offered Rename and Delete that the API then refuses with `403`. The per-resource-access tasks 3.6 left this to the dashboard page, which has `access.level`.

## What Changes

- `dashboards-api` (`MODIFIED`, whole requirement): each `GET /dashboards` row carries `level`, the caller's own level, exactly as `access.level` of the view. It is computed in the same query with the visibility predicates, never the grants or groups; paging and the visible rows do not change.
- `app-navigation` (`MODIFIED`, whole requirement "Dashboards page"): a card's Rename and Delete dashboard need the role and, when the row has `level`, `edit` or above. No `level` (an older server) follows the role alone.
- Code: `api/dashboards.ts` list handler, the OpenAPI text, `docs/api.md`, `types.ts`, `screens/Dashboards.tsx`, tests.

## Capabilities

### Modified Capabilities

- `dashboards-api` and `app-navigation`: the requirements named above, whole (from `per-resource-access` and the living spec).

## Accepted, stated here

- Duplicate: a view holder who has `use` on the source and the editor role keeps Duplicate in the card menu and on the dashboard page. It creates their own new dashboard from data they can already see. Accepted.
- The chat footer text ("Your role can read this conversation but not write to it") is not changed here; it waits for the designer's 3.5.
- All-open resources behave as before except the new `level` field on list rows.
