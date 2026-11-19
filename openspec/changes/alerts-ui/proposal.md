## Why

The backend of alerts, scheduled reports and webhook destinations is merged (`alerts-and-reports`, spec #272, archived with its corrections): the scheduler, the outbox, `jobs-api`, `webhook-channel`. Nobody can use it without calling the API by hand, because the UI waited for the designer. She delivered it on 19 November in the Figma file `PTD-Components`: the components frame `466:9517` ("Alerts — components") and the screens frame `471:10331` ("Alerts — screens"), with her rules, texts and states in the component descriptions.

This change writes those screens and components down as requirements, with her texts, and checks each one against the API that exists. A few fields the screens need are not in the API yet. They are added here as one small delta that only reads.

## What Changes

- **Design-system components** (`@paneloom/design-system`, coded from the Figma; the designer reviews that pull request, owner decision a): the icons `bell`, `mail`, `webhook`, `play`, `send`, `pause`; `JobState`; `AlertBell`; `RecipientChip` and `RecipientsField`; `DayToggle` and `DayPicker`; `Disclosure`; `AlertItem`; `AlertsPanel` (`list`, `empty`, `form-new`, `form-edit`); `AlertRow`, `ReportRow`, `WebhookRow`, each with its header variant; the `Dialog` types `report`, `webhook` and `webhook-secret`; `EmptyState` `page=alerts`. New capability `alert-components`.
- **Frontend screens** (new capability `alerts-screens`, plus deltas):
  - a third top-nav section, Alerts, for editors and admins, with the tabs Alerts and Reports (`app-navigation`);
  - the Alerts tab of the widget inspector, for `KpiCard` and `LineChart` only. It holds the widget's alerts and the alert form, and the line chart shows the threshold while the form is open (`widget-inspector`);
  - the AlertBell in the widget header;
  - the Alerts page: one row per alert, which opens the dashboard with that widget selected and its Alerts tab open;
  - the Reports page, with "New report" and the report dialog;
  - the Settings tab Webhooks. Only admins manage destinations; editors see the list without ⋯ (`settings-screen`).
- **Read-only API delta** (owner decision c). These are new fields on existing routes. There is no new route, no new write path and nothing that touches a user data source.
  - `jobs-api`: on an alert, `failedChecks`, `dashboardTitle` and `widget` (title, component, display format). On a report, `dashboardTitle`, `cards` and `lastRun` (status, time, the counts of cards, the skip reason). On a webhook destination, `usedBy { alerts, reports }`, counted over the jobs the caller can see at `edit`. The `409 webhook_in_use` refusal also names its jobs (`id`, `kind`, `name`) for the admin.
  - `sources-api`: `GET /settings` gains `jobs { email { available, allowedDomains }, webhooks { available, allowedHosts }, minPeriodMinutes }` for editors and admins. That route is the existing configuration response, so no endpoint is added.
- **Owner decision b**: no dry run without an id. "Run now", "Send test" and "Preview email" appear only after the alert or report is saved, as the mockup shows.

## Out of scope, WAITING (the designer has not decided)

- The count badge on the Alerts nav item.
- The dashboard ⋯ menu item "Email report…" and its screen. The report dialog's "Dashboard prefilled" mode exists in the description only; the menu item is not drawn. It stays out of the tasks except as a waiting item.
- The texts of `disabledReason` and of the error classes (`lastErrorClass`), and whether run history has a screen. A skip reason and a fold count on the runs list wait with run history. These are listed in the design's open questions; the tasks that need them are marked WAITING.

## Capabilities

### New Capabilities

- `alert-components`: the design-system components above.
- `alerts-screens`: the Alerts and Reports pages, the report dialog, the AlertBell, the texts and the data flow of each screen.

### Modified Capabilities

- `app-navigation`: an added requirement for the Alerts section and its routes. It extends "Top bar" and "Routes and old links" without restating them; `app-shell` holds a pending delta of "Top bar".
- `widget-inspector`: an added requirement for the Alerts tab. It extends "Tabs".
- `settings-screen`: an added requirement for the Webhooks tab. It extends `app-navigation` "Settings tabs".
- `jobs-api`: an added requirement for the read-only fields of the screens, and a modified "Create and change an alert": `disabledReason` gains `access_lost` and `invalid_schedule`, which the code already writes, and the reset fields are `widgetId`, `condition`, `measure` and `point`.
- `sources-api`: an added requirement for the `jobs` block of `GET /settings`.

## Impact

- Code later, after approval: `packages/design-system` (new components and stories), `packages/frontend` (routes, topbar, inspector, three screens, dialogs), `packages/backend/src/api/{alerts,reports,jobs,webhooks,sources}.ts` and `openapi.ts` (read-only fields only).
- No migration. Every new field is read from columns and rows that exist: `jobs.failures`, `job_runs.outcome`, `job_webhooks`, the dashboards' current version, `sources.currency` and the configuration.
- The per-resource-access rules are unchanged. A hidden resource still gets the exact unknown-id `404`, and a level that is too low gets `403 forbidden`. Job rows still need `edit` on the job's dashboard (row J).
