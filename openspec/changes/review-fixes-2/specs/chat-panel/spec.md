## MODIFIED Requirements

### Requirement: New dashboard

New dashboard SHALL open an empty dashboard on a source chosen in the panel, with the message box focused and suggestions based on the source's columns. The panel's select of the source SHALL be shown only while the dashboard has no widget and `GET /dashboards/:id` answers `sourceLocked: false` (the rule of `dashboards-api`, "A dashboard's source can change until it has had a widget"), including when the empty dashboard is opened again later; otherwise, after the first widget and for a dashboard whose widgets were all removed again, the panel SHALL show the source as text, so that it never offers a choice the server refuses. Changing it SHALL keep the dashboard (its address and history) and SHALL NOT delete and create another. An empty dashboard MAY be saved without a message; it SHALL be listed and can be deleted.

#### Scenario: Choosing a source

- **WHEN** an editor opens `#/dashboards/new`
- **THEN** the panel shows a source select and the message box, and the canvas says what to do next

#### Scenario: Suggestions

- **WHEN** a source is chosen
- **THEN** the panel offers suggestions built from that source's columns

#### Scenario: Leaving empty

- **WHEN** the person leaves a new dashboard without a message
- **THEN** the empty dashboard is listed and can be deleted

#### Scenario: An empty dashboard opened again

- **GIVEN** an empty dashboard, created earlier, with two sources available
- **WHEN** an editor opens it and chooses the other source
- **THEN** one `PUT` carries the empty document and `sourceId`, the address is the same, and the suggestions are those of the other source

#### Scenario: After the first widget

- **WHEN** the dashboard has a widget
- **THEN** the panel shows the source as text and offers no select

#### Scenario: Emptied again

- **GIVEN** a dashboard that had a widget and was saved empty again (`sourceLocked: true`)
- **WHEN** an editor opens it
- **THEN** the panel shows the source as text and no select

#### Scenario: The server refuses

- **WHEN** the `PUT` answers `409` `source_locked`
- **THEN** the panel says "This dashboard has had a widget, so its source can no longer change." and keeps the old source

### Requirement: Suggestions come from numeric columns

The suggestions of an empty dashboard SHALL be built in code from the column names and types of the source (`suggestPrompts`), with no model call, no prompt and no value from the data. For each table, up to four requests, with the numeric columns (the measures; an id, a redacted column and a column with many distinct text values are not offered) first: the first measure per month when the table has a time column, the second measure (or the first when there is only one) by the first category, then the first measure by the category and the second per month, then "Total <measure>". A request that counts rows ("Number of <table> by <category>", "Number of <table> per month") SHALL be offered only for a table with no measure.

#### Scenario: A table with measures

- **GIVEN** a table with the columns `date`, `plan`, `mrr` and `churned_accounts`
- **THEN** the suggestions are "Mrr per month", "Churned accounts by plan", "Mrr by plan" and "Churned accounts per month", and none counts rows

#### Scenario: A table with no measure

- **GIVEN** a table with a `status` category and a `created_at` timestamp only
- **THEN** the suggestions are "Number of <table> by status", "Number of <table> per month" and "The latest <table>"
