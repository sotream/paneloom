# copy-for-ai Specification

## Purpose
TBD - created by archiving change add-query-details-and-copy-for-ai. Update Purpose after archive.

## Requirements

### Requirement: The request is kept with the version

A generation SHALL store its request text, and an AI edit its instruction and the id of the widget it targeted, with the dashboard version it made. A manual save and a revert SHALL store neither. An earlier version SHALL have none.

#### Scenario: A generation

- **WHEN** a dashboard is generated from a request
- **THEN** its first version holds that request and no widget id

#### Scenario: An AI edit

- **WHEN** a widget is edited with an instruction
- **THEN** the new version holds the instruction and the widget's id

### Requirement: Copy endpoint

`POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` SHALL return `forAi` and `sql` as text for the widget in the dashboard's current version. It SHALL compile the stored query, SHALL NOT execute anything on the source and SHALL NOT read any row. It SHALL need the `viewer` role, answer `404` for an unknown dashboard or widget, and not change anything.

#### Scenario: A copy

- **WHEN** a viewer asks for a widget's copy
- **THEN** the answer has `forAi` and `sql`, and the source received no query

#### Scenario: An unknown widget

- **WHEN** the widget id is not in the dashboard
- **THEN** the answer is `404 widget_not_found`

### Requirement: SQL for reading

`sql` SHALL be the display form of the widget's SQL with every parameter filled in as a literal and nothing else: no header or comment line. Strings SHALL be single-quoted with quotes doubled, numbers and booleans written as they are, `null` as `NULL`, dates and timestamps as quoted ISO strings and lists as parenthesised lists. The technical schema qualifier of the source SHALL NOT appear.

#### Scenario: A string with a quote

- **WHEN** a filter value is `O'Neil`
- **THEN** the SQL has `'O''Neil'`

#### Scenario: A CSV source

- **WHEN** the table lives in the schema `csv_ab12cd34`
- **THEN** that qualifier is not in the text

#### Scenario: SQL only

- **WHEN** the copy route answers
- **THEN** the first line of `sql` is `SELECT` and the text has several lines

### Requirement: Text for another AI tool

`forAi` SHALL hold, in this order: the opening line, the request lines (the generation request, then the instructions of AI edits of this widget), the widget's title, a "What it shows" block, its assumptions, the line `The SQL below is for reading, not for running as is.`, `sql`, the source's human name, and the schema as tables and columns with logical types: of the whole source for a caller who has `use` on it (`resource-access`), and only of the tables the widget's query uses (its base table and its joins) for a caller who has not, which is built before `buildForAiParts` runs so no other table reaches it. The request lines SHALL be present for every role, `viewer` included, and SHALL be absent for every role when the dashboard has no stored request. The "What it shows" block SHALL be `What it shows:` followed by one line `- <Period|Filters|Aggregation|Grouping|Sort|Limit>: <text>` for each non-empty entry of `queryDetails`, built from the stored query without a model. Columns that the settings redact SHALL be left out. It SHALL NOT contain any sample value or result row, whatever the `includeSamples` setting is.

#### Scenario: A viewer gets the request

- **WHEN** a viewer asks for the copy of a widget of a dashboard that was generated from a request
- **THEN** `forAi` has the line `Request: <the request>` and is otherwise the same as an editor's

#### Scenario: Edit instructions for every role

- **WHEN** the widget was changed twice with AI instructions
- **THEN** `forAi` of a viewer, an editor and an admin has the two `Edit instruction:` lines after the request, oldest first

#### Scenario: No stored request

- **WHEN** the dashboard has no stored request (written by hand, or made before requests were kept)
- **THEN** `forAi` has no request line and no empty section, for every role

#### Scenario: A redacted column

- **WHEN** a column is in the redacted list
- **THEN** its name is not in the schema part

#### Scenario: Samples switched on

- **WHEN** `includeSamples` is on
- **THEN** `forAi` still holds no sample value

### Requirement: Opening line

`forAi` SHALL start with one fixed opening line (default: "Help me understand and check this dashboard widget. Its query and schema are below; no data is included."), for every role including `viewer`. Everything after it SHALL stay as the existing requirement says; the line SHALL be a constant next to the text builder.

#### Scenario: Editor text

- **WHEN** an editor calls the copy route
- **THEN** `forAi` starts with the opening line and the rest is unchanged

#### Scenario: Viewer text

- **WHEN** a viewer calls the copy route
- **THEN** `forAi` starts with the opening line and has no request lines

### Requirement: The generated direction line is copied

The "Assumptions:" section of the text built for another AI tool SHALL list the model's assumptions and then the generated direction lines of `widget-assumptions` (same helper, same strings, the legacy direction sentence hidden as there), each as `- <line>`. The section SHALL appear when either exists.

#### Scenario: A KpiCard

- **WHEN** a `KpiCard` with `polarity` `higher_is_better` and one assumption is copied
- **THEN** the section is "Assumptions:", "- <the assumption>", "- Higher is better"

#### Scenario: Only a generated line

- **WHEN** a `KpiCard` with no assumptions and no polarity is copied
- **THEN** the section holds "- Direction unclear: a rise is not marked as good or bad"

#### Scenario: A chart

- **WHEN** a `BarChart` with no assumptions is copied
- **THEN** there is no "Assumptions:" section, as before

### Requirement: Copy for AI lists Choices with their source, without names

The section of the text built for another AI tool that was "Assumptions:" SHALL be "Choices:" and SHALL list the widget's choice rows (stored assumptions, direction lines, pinned Title and Sort rows, in that order) as `- <text> (AI)` or `- <text> (set by a person)`, by the source of the row, and SHALL NOT contain any name or label of an actor. The section SHALL appear when there is any row. The rest of the text SHALL be unchanged.

#### Scenario: A mixed widget

- **WHEN** a KPI card with the assumption "Counts leads.", a pinned direction "Lower is better" and a pinned title "Won leads" is copied
- **THEN** the section is "Choices:", "- Counts leads. (AI)", "- Lower is better (set by a person)", "- Title: Won leads (set by a person)"

#### Scenario: No names

- **WHEN** a person named Ana pinned the title
- **THEN** the copied text does not contain "Ana"

### Requirement: Copy for AI groups the choices by source

The section of the text built for another AI tool that was "Choices:" SHALL be replaced by up to two groups, in this order and with exactly these headings: "Set by the user (keep):" and "AI assumptions (check):". Each group SHALL list its rows as `- <text>`, the rows being those of `choiceRows` (the stored assumptions, the direction lines, and the pinned Title and Sort rows): a row of a pinned path SHALL be in the first group and every other row in the second, each in the order of `choiceRows`. A group with no rows SHALL be left out with its heading, there SHALL be no section when there are no rows, there SHALL be no suffix such as "(AI)" and no name of any person, and the period row SHALL NOT be in it. The rest of the text SHALL be unchanged.

#### Scenario: Both groups

- **WHEN** a KPI card with the assumption "A lead counts in the month it was created" and a pinned direction "Higher is better" is copied
- **THEN** the section reads "Set by the user (keep):", "- Higher is better", "AI assumptions (check):", "- A lead counts in the month it was created"

#### Scenario: One group

- **WHEN** the widget has only AI rows, or only pinned ones
- **THEN** only that group is printed

#### Scenario: Nothing to say

- **WHEN** a widget has no rows
- **THEN** the text has neither heading

#### Scenario: No names

- **WHEN** a person named Ana pinned the title
- **THEN** the copied text does not contain "Ana"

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

### Requirement: The copy route also answers its text in parts

`POST /api/v1/dashboards/:id/widgets/:widgetId/copy` SHALL answer, besides `forAi` and `sql` (both unchanged), `parts` `{ opening, requests, filters, widget, source, schema }`: the first four as before; `source` the source's name and `schema` its schema lines joined by newlines (no hidden column, and cut to the widget's tables for a caller without `use`), the same as at the end of `widget`. `parts` SHALL follow the same rules as `forAi`: no row, no sample, no hidden column, and the same roles.

#### Scenario: Source and schema in parts

- **WHEN** a widget is copied
- **THEN** `parts.source` is the source's name, `parts.schema` the schema lines, and `widget` still ends with them

#### Scenario: A caller without use on the source

- **GIVEN** a source with tables `orders`, `customers` and `salaries`, a widget over `orders` joined to `customers`, and a caller with `view` on the dashboard and no `use` on the source
- **WHEN** the widget is copied
- **THEN** `forAi` and `parts.schema` name `orders` and `customers` only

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

### Requirement: The clipboard write starts in the click

Copy for AI and Copy link SHALL start the clipboard write in the click, before any answer is awaited: with `ClipboardItem`, `navigator.clipboard.write` with a `text/plain` item whose value is a promise of the text; where `ClipboardItem` or `write` does not exist, they SHALL wait for the text and use `writeText`.

#### Scenario: Safari

- **WHEN** the item is clicked and `ClipboardItem` exists
- **THEN** `write` has been called before the copy answers arrive, and the text is that of the answers

#### Scenario: No ClipboardItem

- **WHEN** `ClipboardItem` does not exist
- **THEN** the text is written with `writeText` once it is built

### Requirement: Copy for AI says what was joined and nothing about relations

This requirement extends "Text for another AI tool". For a widget with joins, the "What it shows" block SHALL have a `- Joins: <the joined line of query details>` line after Period and Filters, and `sql` SHALL be the widget's SQL with its joins. The schema lines (`table`, then `  column: type`) SHALL be exactly what they were: no relation, no key column, no constraint name, no index fact, and no hidden column. A viewer SHALL get the same text as an editor. For a widget with no join the text SHALL be byte-equal to what it was.

#### Scenario: A joined widget

- **WHEN** the copy route is called for "revenue by region" with a join
- **THEN** `forAi` has the line `- Joins: customers`, `sql` has `LEFT JOIN`, and no line of the schema holds `fk`, `references`, `->` or a key column mark

#### Scenario: Unchanged without joins

- **WHEN** the existing copy tests run
- **THEN** every `forAi`, `sql` and `parts` equals what it was
