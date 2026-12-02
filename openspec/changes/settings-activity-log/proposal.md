## Why

`GET /api/v1/runs` (admin only) is the log of everything the app did: generations, edits, queries, deletions, chats, file replacements, exports, alert and report checks, notifications, job changes and access changes. No screen shows it. In issue #747 the designer made it a Settings tab for admins.

## What Changes

- Settings gets a last tab in its tab bar (`settings-page-layout`), **Activity** (`#/settings/activity`), for admins only. Other roles do not see the tab, and the route shows the not-found screen.
- A toolbar row holds two 200 px `Select`s, labelled for assistive technology "Event" and "Dashboard": "All events" plus the kinds in words (→ `kind`), and "All dashboards" plus the dashboards (→ `dashboardId`). There is no action.
- `ActivityRow` table:
  - Columns: Time (104), Event (grows), By (200), Dashboard (180), Status (140), Took (72), and a chevron.
  - Rows are grouped by day (Today, Yesterday, "Nov 25"), newest first, 50 a page, with "Load older events" (`before`).
  - Event: line 1 is the kind in words (Generated, Edited, Query, …). Line 2 is `text`, or the dashboard title.
  - By: `actor.label`, 'Token "…"', or "scheduler". Dashboard: its title, "Deleted dashboard" (`text-muted`) when it was deleted, or "—" when the event has none. Status: OK, Rejected (neutral, "Rejected: <reason>"), or another word; Error, Failed, Timeout, Unreachable and Refused in `status-error`. Took: "340 ms" or "6.2 s", with "—" for 0.
  - Time: `HH:mm` within the day groups.
- Details: `displaySql` in a code block with "Copy SQL", Parameters, Widget, Model and prompt ids, and Trace id.
- With no matching entry: "No events match these filters" and "Clear filters". With no entry at all: "No events yet.". A failed read: "The activity could not be loaded." with "Try again".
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

`audit-log` gets added requirements only. The tab sits in the Settings tab bar of `settings-page-layout`, so archive **after `settings-page-layout`**.

## Impact

- `packages/design-system`: `ActivityRow` (`kind=header | row`), with stories in light and dark.
- `packages/frontend`: `screens/Settings.tsx` (the tab, admin only), a new `screens/Activity.tsx`, `api.ts` (the read-only entry type and `listActivity`), the router (`#/settings/activity`).
- `docs/ui.md`, `CHANGELOG.md`.
- `packages/backend`:
  - a migration adds `audit.reason`, with its upgrade fixture and test;
  - the run and export paths write `reason`;
  - `api/runs.ts` returns `reason` and `widgetTitle`;
  - `api/openapi.ts` and `docs/api.md` document them.

## Decisions

- Owner, 27 Nov: the rejection reason and the widget title are added as read-only API fields (above).
- Designer, 1 Dec (#747, #744): "Deleted dashboard" in `text-muted`; the five failure statuses in `status-error`, "Rejected" neutral; the texts "No events yet.", "The activity could not be loaded." with "Try again", the hidden labels "Event" and "Dashboard", `HH:mm` within the day groups, and "No events match these filters" with "Clear filters"; Activity is the last tab of the Settings tab bar.

## Open questions

1. **API message (owner, small fix).** The `400` text of `GET /runs` for an unknown kind does not list `access` ("Must be generate, … notify or job."). The route accepts `access`. Fix it as a bug against the existing spec?
