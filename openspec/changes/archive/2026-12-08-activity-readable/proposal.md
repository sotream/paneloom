## Why

The Activity tab of the 7 Dec build has too much empty space (the Event fill column left about 650 px between the event and who did it), the details are hard to read and use, and it differs from Figma in places. The designer's issue #910 (https://github.com/sotream/paneloom/issues/910, Figma `PTD-Components` node 662-26550, where the Event column is still the old wide one) lists 13 items and two decisions. One decision replaces the rule of 5 Dec (#854, #855) that Event is the fill column.

## What Changes

- **The table:** Event is 400 px and wraps; the block is as wide as the table, not always 1200 px. No fill on the header and day rows of the borderless tables (Activity, Alerts, Reports, Webhooks); View data and Access tokens keep theirs. Every cell starts on the line of the event's name, which is `body-strong`. The line under the tabs starts where the table does, 12 px left of the text line, on every tab. The chevron points right (closed) and down (open). By reads "Server token" instead of "static token", and so does every other place that shows this actor (Version history, chat author, Choices badge); a display mapping only.
- **The details:** parameters as "$1 = month", one per line. "Copy SQL" copies the query with the values filled in, as the inspector does. A click anywhere on the row toggles it; the chevron stays the keyboard button. The details continue the row (same fill, full width, no line between, no rounded corners, the line under them) and start on the text line of the Event column; no "SQL" label and the code block takes the whole width. The chevron's tooltip is "Show details" / "Hide details".
- **API (additive, read-only):** `GET /api/v1/runs` entries with `sql` carry `copySql`, so the copy needs no second request and uses the one rule of `copy-for-ai`.

## Capabilities

### Modified Capabilities

- `activity-log`: "The Activity tab", "The Activity list", "The event column", "Activity details", "The Activity table header spans the row" (MODIFIED, all scenarios kept; new scenarios added to them).
- `page-table-widths`: "A column is as wide as its content", "At most one fill column" (MODIFIED, all scenarios kept).
- `app-navigation`: "A tabbed page is one block" (MODIFIED, all scenarios kept); "The line under the tabs starts where the table does" and "A header fill only on a bordered table" (ADDED).
- `activity-log`: also "The server token has one name wherever a person sees it" (ADDED).
- `audit-log`: "A run entry carries the SQL to copy" (ADDED).

## Impact

`packages/design-system` (`ActivityRow.tsx`, `activity.css`, `alerts.css` header, `Tabs` line, stories), `packages/frontend` (`Activity.tsx`, `messages`), `packages/backend` (`GET /runs`, OpenAPI), docs, `CHANGELOG.md`. No migration, no write path to a source. Dates in the copy follow the single format of the open change `one-date-format` ("4 Dec 2026"); this change adds no date: the day headings and the parameter values (`2026-02-01` is the value sent to the database, not a date for reading) are not changed here.
