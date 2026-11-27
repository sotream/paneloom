## Why

`GET /api/v1/runs` (admin only) is the log of everything the app did: generations, edits, queries, deletions, chats, file replacements, exports, alert and report checks, notifications, job changes and access changes. No screen shows it. In issue #747 the designer made it a Settings tab for admins.

## What Changes

- Settings gets a last tab, **Activity** (`#/settings/activity`), for admins only. Other roles do not see the tab, and the route shows the not-found screen.
- A toolbar row holds two 200 px `Select`s: "All events" plus the kinds in words (→ `kind`), and "All dashboards" plus the dashboards (→ `dashboardId`). There is no action.
- `ActivityRow` table:
  - Columns: Time (104), Event (grows), By (200), Dashboard (180), Status (140), Took (72), and a chevron.
  - Rows are grouped by day (Today, Yesterday, "Nov 25"), newest first, 50 a page, with "Load older events" (`before`).
  - Event: line 1 is the kind in words (Generated, Edited, Query, …). Line 2 is `text`, or the dashboard title.
  - By: `actor.label`, 'Token "…"', or "scheduler". Dashboard: its title, or "—". Status: OK, Error (`status-error`), Rejected, or another word. Took: "340 ms" or "6.2 s", with "—" for 0.
- Details: `displaySql` in a code block with "Copy SQL", Parameters, Widget, Model and prompt ids, and Trace id.
- With no matching entry: "No events match these filters." and "Clear filters".
- No secret, token value, address or `actor.id` is shown (only labels).
- Two read-only API fields, approved by the owner on 27 Nov. There is no new route, and nothing is written to a user data source.
  - `reason` on a rejected audit entry (`budget_exceeded` or `query_rejected`), so Status can say "Rejected: source budget used up". It needs one additive migration of the internal store (`audit.reason`).
  - `widgetTitle`, resolved when the log is read from the dashboard's current version, with no column.
- Every other field used is in the entry of `GET /api/v1/runs`: `id`, `at`, `kind`, `status`, `durationMs`, `sourceId`, `dashboardId`, `widgetId`, `text`, `sql`, `displaySql`, `params`, `model`, `promptIds`, `traceId`, `actor { id, kind, label }`. The query parameters used are `limit`, `before`, `kind` and `dashboardId`.

## Capabilities

### New Capabilities

- `activity-log`: the tab (it extends `app-navigation` "Settings tabs" and "Routes and old links" and `settings-screen` "The Webhooks tab" without restating them), the filters, the list, the event column and the details.

### Modified Capabilities

- `audit-log`: added "A rejected entry names its reason" and "An entry names its widget". Both extend existing requirements without restating them.

## Archive order

Nothing is modified, so there is no ordering constraint. The tab uses the toolbar row of `list-page-layout`, so archive after that change.

## Impact

- `packages/design-system`: `ActivityRow` (`kind=header | row`), with stories in light and dark.
- `packages/frontend`: `screens/Settings.tsx` (the tab, admin only), a new `screens/Activity.tsx`, `api.ts` (the read-only entry type and `listActivity`), the router (`#/settings/activity`).
- `docs/ui.md`, `CHANGELOG.md`.
- `packages/backend`:
  - a migration adds `audit.reason`, with its upgrade fixture and test;
  - the run and export paths write `reason`;
  - `api/runs.ts` returns `reason` and `widgetTitle`;
  - `api/openapi.ts` and `docs/api.md` document them.

## Open questions

Owner decisions of 27 Nov: the rejection reason and the widget title are added as read-only API fields (above).

1. **Settings layout (designer).** She wants the #744 layout here: tab bar, toolbar row, list. `list-page-layout` leaves Settings as it is until she decides how Settings is named without a title. So Activity uses today's Settings header and tabs, with the toolbar row inside the tab.
2. **Deleted dashboards (designer).** An entry keeps its `dashboardId` after the dashboard is deleted, but its title is gone. We show "—". Would "Deleted dashboard" be better?
3. **Which statuses are red (designer).** She marks only "Error". `failed`, `timeout`, `unreachable` and `refused` are also failures. Should they be in `status-error` too?
4. **Unstated texts (designer).** We had to choose words for these: an empty log with no filter ("No events yet."), the load failure ("The activity could not be loaded." with "Try again"), the hidden labels of the two Selects ("Event", "Dashboard") and the Time format (`HH:mm`). Confirm or replace them.
5. **API message (owner, small fix).** The `400` text of `GET /runs` for an unknown kind does not list `access` ("Must be generate, … notify or job."). The route accepts `access`. Fix it as a bug against the existing spec?
