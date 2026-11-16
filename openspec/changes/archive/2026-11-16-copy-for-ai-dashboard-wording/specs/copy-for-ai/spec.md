## MODIFIED Requirements

### Requirement: Dashboard Copy for AI

The dashboard menu item "Copy for AI" SHALL copy one text built from the copy route's `parts` for each widget that is not a Filter, in dashboard order, sending the dashboard filters the person has chosen (id and value only, as the inspector's Copy for AI does). The text SHALL be, in order: `Dashboard: <title>`; the dashboard's own opening line once, "Help me understand and check this dashboard. The query and schema of each widget are below; no data is included."; the `Request:` lines once, a line that two widgets share appearing once; the filters line, "Filters (chosen by the person viewing the dashboard, not part of the widgets): <sentences joined by `; `>" with the sentences the server applied to any widget, or, when none was applied and the person chose some, "Filters chosen but not applied to any widget: <the chosen filters as sentences joined by `; `>", or "No filters applied" when none was chosen; `Source: <name>` and `Schema:` with its lines once, when every copied widget has the same source and the same schema (otherwise each widget keeps its own); then the widgets' texts separated by a line `---`. A widget whose filters differ from the applied set SHALL say under its title which filters were applied to it. A widget whose request failed SHALL be the one line `Widget "<title>": could not be copied (<class>)` where `<class>` is one of "not allowed", "widget not found", "query rejected", "too many requests", "server error", "request refused" or "network error" and never a message or a body. When every widget failed, nothing SHALL be written and the item SHALL say "Could not copy". The item SHALL be available to every role, SHALL keep the menu open and SHALL say "Copied" or "Could not copy" for 2 s. The text SHALL hold no row and no sample, and no hidden column. The per-widget text (inspector, `forAi`) SHALL keep its own opening line.

#### Scenario: Shared source and schema

- **WHEN** every widget of the dashboard is on the same source with the same schema
- **THEN** `Source:` and `Schema:` appear once, after the filters line, and in no widget block

#### Scenario: Different schemas

- **WHEN** two widgets have different schemas
- **THEN** each widget block keeps its own `Source:` and `Schema:` and the top has none

#### Scenario: Chosen but not applied

- **WHEN** the person chose "Plan is Pro" and the server applied it to no widget
- **THEN** the line is "Filters chosen but not applied to any widget: Plan is Pro"

#### Scenario: Nothing chosen

- **WHEN** no filter has a value
- **THEN** the line is "No filters applied"

### Requirement: The copy route also answers its text in parts

`POST /api/v1/dashboards/:id/widgets/:widgetId/copy` SHALL answer, besides `forAi` and `sql` (both unchanged), `parts` `{ opening, requests, filters, widget, source, schema }`: the first four as before; `source` the source's name and `schema` its schema lines joined by newlines (no hidden column), the same as at the end of `widget`. `parts` SHALL follow the same rules as `forAi`: no row, no sample, no hidden column, and the same roles.

#### Scenario: Source and schema in parts

- **WHEN** a widget is copied
- **THEN** `parts.source` is the source's name, `parts.schema` the schema lines, and `widget` still ends with them
