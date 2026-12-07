## Context

Issue #883 (https://github.com/sotream/paneloom/issues/883) by the designer, Figma `PTD-Components`, page Dashboards & Sources. The current flow is in `source-screens` ("Replace the file of a CSV source") and `source-replace`. Paneloom is read-only toward user data sources (spec section 6): nothing here writes to a source; the replacement writes only to the CSV sandbox, as before, and every new field is derived from stored columns and documents.

## Decisions

### Her decisions (issue #883, "Decision / Why / Rejected")

- **Decision:** the button is red only when something breaks. **Why:** a newer file is routine work; a red button every time stops being a warning. **Rejected:** always primary (the rule of 16 Nov); always red. Source: #883.
- **Decision:** a marker on the card, besides the Notice. **Why:** the Notice is seen once and by one person; the marker stays until it is fixed and everyone who can fix it sees it. **Rejected:** the Notice only. Source: #883.
- **Decision (#883, answer of 7 Dec): the result Notice has no close button. The success Notice goes away when the person leaves the Sources page. The warning one stays until a reload, as before.** **Why:** the success Notice asks for nothing, so there is no reason to meet it again. The warning has the links the person comes back for. **Rejected:** both until a reload; a close button. Source: #883.
- **Decision:** replacing the file, not editing rows in Paneloom. **Why:** Paneloom only reads data; edits here would be lost with the next export. **Rejected:** a table editor. Source: #883.

### Other items of the issue taken as specified (no Decision block; Rejected: none stated; her answers of 7 Dec confirm items 1, 3, 5, 6, 7 of the questions, "1 row" and "1 column", and use "a yes/no value" for a boolean)

- Step 1 text, disabled "Replace file", step 2 at 480 px, file line, "will keep working" sentences, the warning Notice and the widget rows, the permanent deletion line, the footer and "Replacing…" (items 1 to 9); the result Notice, its persistence and the link behaviour (10 to 12); the broken widget copy and "Edit widget" (13, 14); the card marker, what it counts, who sees it, CSV first (15 to 18). Source: #883.

### Engineering decisions

- **The reason a widget broke comes from the server, not from the message.** The run's `422` today carries `The query was rejected (<code>)` only. After the failure the server re-validates the widget against the source's columns (`validateWidget`, the check the preview already uses) and adds `problem`, `column`, `received`, `allowed`. Why: one rule for "no longer fits" in the preview, the marker and the widget. Rejected: parsing the message on the client; a new status code.
- **The `200` of `PUT` carries `dashboards`.** The Notice needs the widget ids and titles by dashboard after the dialog is gone. Reading them from the transaction keeps them equal to the number the person confirmed (`affected`). Rejected: a second `POST .../preview` after the swap (it would compare against the new file as the old one and find nothing).
- **The preview widgets carry `type`.** For the row icon. The map from type to icon is the one of the scope chip (`ask-ai-panel-scope`); no second map.
- **The marker is computed on every list request** from the current version and the stored columns, not stored: it goes away by itself when the widgets are fixed, and no migration is needed. Cost: one `validateWidget` per widget of each listed editable dashboard (at most 200 dashboards per page); pure and in memory. The field exists only for `edit` or `manage` rows.
- **The link carries the widget in the hash query** (`#/dashboards/<id>?widget=<widgetId>`) and the router drops it after the scroll, so Back and a reload do not scroll twice. It reuses the scroll and the 1 s `peek` of a change row in the chat.
- **The warning Notice state lives above the Sources screen** (the app shell, in memory), so it survives a visit to a dashboard and dies with a reload; the success Notice is local to the screen and goes with it. Either is replaced by the next result.
- **Focus starts on Cancel in both variants of step 2** (the existing rule); hers names it only for the danger variant. She confirmed it (7 Dec). Step 1 reads the number of dashboards from `dashboardCount` of the source list, so it needs no request.
- **Dates:** the copy holds none. Any later date in this flow follows the one format of open spec PR #882 ("4 Dec 2026").
- **Depends on PR #882** (`dashboards-page-tools`) only for the order "marker, then match line" on the card; the marker works without it.

## Risks / Trade-offs

- The list endpoint does more work per request (validation of widgets). It is bounded (200 rows) and in memory; if it shows in profiles, cache per `(dashboardId, version, dataset id)`.
- The widget error check runs only after a failed run, so the happy path is unchanged.

## Open Questions

None.
