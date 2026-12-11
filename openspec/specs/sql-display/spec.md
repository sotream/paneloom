# sql-display Specification

## Purpose
TBD - created by archiving change polish-widget-inspector. Update Purpose after archive.

## Requirements

### Requirement: Display form of SQL

`displaySql(sql)` SHALL return the compiled SQL laid out one clause per line: `SELECT` with one item per line indented two spaces, `FROM`, `WHERE` with each `AND` on its own line indented two spaces, `GROUP BY`, `ORDER BY` and `LIMIT` on their own lines. It SHALL split only at nesting depth 0 and outside quoted identifiers and string literals, SHALL change nothing but whitespace, and SHALL return an input of an unrecognised shape unchanged. It SHALL NOT call a model or a database. The executed SQL SHALL stay byte-for-byte what the compiler returns.

#### Scenario: Layout

- **WHEN** the compiled SQL is `SELECT "stage" AS "stage", COUNT(*) AS "leads" FROM "crm"."leads" WHERE "amount" > $1 AND "stage" = $2 GROUP BY "stage" ORDER BY "leads" DESC LIMIT $3`
- **THEN** the display form has `SELECT`, two indented select lines, `FROM`, `WHERE "amount" > $1`, `  AND "stage" = $2`, `GROUP BY`, `ORDER BY` and `LIMIT` each on its own line

#### Scenario: Only whitespace changes

- **WHEN** `displaySql` runs on the compiled SQL of every compiler fixture
- **THEN** the input and the output are equal once whitespace runs are removed, and the compiler's own expectations pass unchanged

#### Scenario: Commas and keywords inside a call or a name

- **WHEN** a select item is `date_trunc($1::text, "created_at")` or a column is named `"from, where"`
- **THEN** it stays on one line

#### Scenario: Unknown shape

- **WHEN** the SQL has a subquery
- **THEN** it is returned unchanged

### Requirement: Display SQL in the run result and the Query tab

The run result SHALL carry `displaySql` next to `sql` wherever it carries `sql`. The Query tab SHALL show `displaySql`, keep the Parameters list, and apply the 5-line collapse to it.

#### Scenario: Collapse

- **WHEN** a widget's display SQL has 8 lines
- **THEN** the Query tab shows 5 lines and the toggle "Show full query · 8 lines"

#### Scenario: Executed SQL

- **WHEN** the widget runs
- **THEN** the query sent to the source is the compiler's `sql`, not the display form

### Requirement: A long line wraps

The SQL in the Query tab SHALL keep the line breaks of the display form and SHALL NOT break a line inside a word (an identifier is never split). The SQL block SHALL have a 1 px `border-default` frame and no edge shadow or gradient. A line that is longer than the panel SHALL soft-wrap at spaces; only a single token longer than the panel SHALL scroll sideways inside the SQL block, with a thin scrollbar shown only when there is something to scroll. The block SHALL be drawn by the design-system `ScrollArea` (see `data-table` "ScrollArea"), which adds no scrollbar track and no fade while nothing scrolls vertically; the SQL block has no height bound, so it never scrolls vertically and never shows a fade (no gradient, #1023). The block SHALL be a `region` named "Query text" with `tabindex="0"` (the pattern of the scroll region of `DataTable`), and SHALL show a visible focus ring. The panel itself SHALL NOT scroll sideways.

#### Scenario: A long line

- **WHEN** the display SQL has a line longer than the inspector is wide
- **THEN** the line wraps at a space so its end is visible without scrolling, no identifier is split, the block has a `border-default` frame and no edge shadow, and the panel does not scroll sideways

#### Scenario: Keyboard

- **WHEN** the person tabs into the SQL block
- **THEN** it takes focus, shows the ring, is announced as "Query text", and the arrow keys scroll it
