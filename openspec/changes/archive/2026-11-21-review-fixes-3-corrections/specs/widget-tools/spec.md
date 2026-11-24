## MODIFIED Requirements

### Requirement: Query view

Each widget header SHALL have a button "Show query" (accessible name "Show query for <title>"; the icon-only button's tooltip and any visible text stay "Show query"; `aria-expanded`), disabled while the widget has no successful run. Opening it SHALL show a `region` named "Query of <title>" with the SQL of the last successful run in a `pre` (as text), the parameters as a list "$1: <value>" in order (the text "No parameters." when none), a button "Copy SQL" that writes the SQL to `navigator.clipboard` and shows `role="status"` "Copied.", and the line "This query is read-only: it runs on a read-only connection." Nothing else from the answer (rows, columns) appears in the region.

#### Scenario: Show the query

- **GIVEN** `leads-total` ran with `sql` `SELECT count(*) AS lead_count FROM crm.leads` and `params` `[]`
- **WHEN** the user presses "Show query for Leads"
- **THEN** the region "Query of Leads" holds that SQL and "No parameters.", and `aria-expanded` is `true`

#### Scenario: Parameters

- **GIVEN** `params` `["2026-01-01", 20]`
- **THEN** the region lists `$1: 2026-01-01` and `$2: 20`

#### Scenario: Copy

- **WHEN** the user presses "Copy SQL"
- **THEN** `navigator.clipboard.writeText` was called with the SQL and "Copied." is shown

#### Scenario: Not before a run

- **GIVEN** a widget whose run failed
- **THEN** its "Show query" button is disabled

#### Scenario: SQL is text

- **GIVEN** `sql` `SELECT '<b>x</b>'`
- **THEN** the DOM has no `b` element from it
