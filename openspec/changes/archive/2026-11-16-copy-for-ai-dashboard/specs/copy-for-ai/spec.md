## ADDED Requirements

### Requirement: The copy route also answers its text in parts

`POST /api/v1/dashboards/:id/widgets/:widgetId/copy` SHALL answer, besides `forAi` and `sql` (both unchanged), `parts` `{ opening, requests, filters, widget }`: `opening` the fixed opening line; `requests` the `Request: <text>` lines of the generation requests, oldest first; `filters` the sentences of the dashboard filters applied to the widget (as in the "Dashboard filter" line, none when none applied); `widget` the rest of the text, from the instructions of AI edits of the widget to the schema, without the opening, the request lines and the filter lines. `parts` SHALL follow the same rules as `forAi`: no row, no sample, no hidden column, and the same roles.

#### Scenario: A widget with a request, an edit and a filter

- **WHEN** a widget with a generation request, one AI edit instruction and the plan filter "Pro" is copied
- **THEN** `parts.requests` is the one `Request:` line, `parts.filters` is `["Plan is Pro"]`, `parts.widget` starts with the `Edit instruction:` line and has no `Request:` line, and `forAi` is as before

#### Scenario: A hidden column

- **WHEN** the filtered column is hidden in Settings
- **THEN** `parts.filters` is empty and `parts` has no hidden column

### Requirement: Dashboard Copy for AI

The dashboard menu item "Copy for AI" SHALL copy one text built from the copy route's `parts` for each widget that is not a Filter, in dashboard order, sending the dashboard filters the person has chosen (id and value only, as the inspector's Copy for AI does). The text SHALL be, in order: `Dashboard: <title>`; the opening line once; the `Request:` lines once, a line that two widgets share appearing once; the filters line, "Filters (chosen by the person viewing the dashboard, not part of the widgets): <sentences joined by `; `>" with the sentences the server applied to any widget, or "No filters applied"; then the widgets' texts separated by a line `---`. A widget whose filters differ from that set SHALL say under its title which filters were applied to it. A widget whose request failed SHALL be the one line `Widget "<title>": could not be copied (<class>)` where `<class>` is one of "not allowed", "widget not found", "query rejected", "too many requests", "server error", "request refused" or "network error" and never a message or a body. When every widget failed, nothing SHALL be written and the item SHALL say "Could not copy". The item SHALL be available to every role, SHALL keep the menu open and SHALL say "Copied" or "Could not copy" for 2 s. The text SHALL hold no row and no sample, and no hidden column.

#### Scenario: Three widgets, one filter, one failure

- **WHEN** the dashboard has three widgets, the stage filter is "won" and one widget's copy answers 500
- **THEN** the text has the title, the opening line and the request once, the filters line "Stage is won", two widget texts and the line `Widget "<title>": could not be copied (server error)`

#### Scenario: No filter chosen

- **WHEN** no filter has a value
- **THEN** the filters line is "No filters applied"

#### Scenario: Every widget failed

- **WHEN** every copy request fails
- **THEN** the item says "Could not copy" and the clipboard is not written

### Requirement: The clipboard write starts in the click

Copy for AI and Copy link SHALL start the clipboard write in the click, before any answer is awaited: with `ClipboardItem`, `navigator.clipboard.write` with a `text/plain` item whose value is a promise of the text; where `ClipboardItem` or `write` does not exist, they SHALL wait for the text and use `writeText`.

#### Scenario: Safari

- **WHEN** the item is clicked and `ClipboardItem` exists
- **THEN** `write` has been called before the copy answers arrive, and the text is that of the answers

#### Scenario: No ClipboardItem

- **WHEN** `ClipboardItem` does not exist
- **THEN** the text is written with `writeText` once it is built

## MODIFIED Requirements

### Requirement: Copy for AI can carry the dashboard filters

`POST /api/v1/dashboards/:id/widgets/:widgetId/copy` SHALL accept the same optional `filters`, validate and apply them as the run does, and when at least one is applied SHALL add the line "Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): <text>" under "What it shows" and SHALL show the SQL with the condition. A skipped filter SHALL add nothing. A hidden column SHALL never be filtered, so never appear. The frontend SHALL send the filters only when "Copy for AI" is used on a widget (in the inspector) or on the dashboard (the menu item, to every widget it copies); the model flows (`generate`, `edit`) SHALL NOT take filters and no filter SHALL reach a model.

#### Scenario: Copy on a filtered KPI

- **WHEN** the plan filter is "Pro" and Copy for AI is used on the KPI
- **THEN** the text has the line "Dashboard filter (chosen by the person viewing the dashboard, not part of the widget): Plan is Pro" and the SQL with `plan`

#### Scenario: The edit flow

- **WHEN** a widget is edited with the plan filter chosen
- **THEN** the request to the model has no filter

#### Scenario: Copy on the dashboard

- **WHEN** the plan filter is "Pro" and the dashboard menu's Copy for AI is used
- **THEN** each copy request has the filter `{ filterId, value: "Pro" }` and the text says "Plan is Pro" once, near the top
