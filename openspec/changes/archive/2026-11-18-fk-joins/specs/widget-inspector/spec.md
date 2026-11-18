## ADDED Requirements

### Requirement: The Query tab names the joins

This requirement extends "Query tab". For a widget with joins, "Query details" SHALL have a row "Joins" (after Filters, before Dashboard filter) whose value is the joined line of `queryDetails` ("customers, products"), and no row when there is no join. The "Source" row reads `name · PostgreSQL|CSV` as before (a MySQL label comes with its adapter). Nothing else of the tab changes for a widget with no join.

#### Scenario: A joined widget

- **WHEN** the Query tab of a widget joined to `customers` is open
- **THEN** the details have the row "Joins: customers"

#### Scenario: No join

- **WHEN** the tab of any other widget is open
- **THEN** there is no "Joins" row

### Requirement: The Query tab suggests SQL for the database, and never runs it

The Query tab of a widget that is not a Filter SHALL show, after Parameters and before "Export data", a section headed "Make this query cheaper" (an `h3` with an id, the section `aria-labelledby` it), only when the widget's latest run answer or its latest `query_too_expensive` refusal carried `hints` (`join-hints`); otherwise the section is absent. Every role that can see the tab sees it: the identifiers in it are in the SQL above it. The section SHALL start with the paragraph "Paneloom only reads your data. It never creates anything. These are suggestions for someone who can change the database: read them, then run them yourself." and then show, for each entry of `hints.indexes`, and for `hints.view`, one block:

- A line of text, one of: for an index, "Index on <table> (<columns>)" and below it "This query reads about <rows> rows of <table> to join it. An index on these columns may let the database skip most of them." (`<rows>` as the app writes counts: "4 million"); for the view, "A view that joins <tables>" and below it "A view is not faster by itself. It gives you one table to point a widget at, and a place to decide how repeated rows are handled. Ask whoever runs the database about a materialized view if it is still slow." (a view block is shown only after a refusal).
- The `sql` of the hint, in a read-only `<pre><code>` that is a focusable region (`tabindex="0"`, `role="region"`, `aria-label` "Suggested SQL: <the line of text>"), set as text (never as markup), wrapping within the panel or scrolling inside itself so that the page does not scroll sideways at 320 px.
- A design-system `CopyButton`, secondary, size sm, labelled "Copy index SQL" or "Copy view SQL", that copies exactly the text shown (no fetch, no change), with its status in the button's own `role="status"` line.

The section SHALL use no Notice, no modal, no toast and no colour as the only carrier of meaning, SHALL read in both themes with the tokens, and SHALL NOT contain a button that runs, applies or sends the SQL anywhere, a link that does, or any `fetch` of it. The hint is ephemeral: it is held with the run answer and is gone when the widget is run again without it. The wording and the place of the section are the designer's to confirm before the frontend pull request starts.

#### Scenario: An index hint

- **GIVEN** a run answer with `hints.indexes` `[{ table: "orders", columns: ["customer_id"], rows: 4000000, sql }]`
- **WHEN** the Query tab opens
- **THEN** the section shows the paragraph, "Index on orders (customer_id)", the sentence with "4 million", the SQL in a region named "Suggested SQL: Index on orders (customer_id)", and a "Copy index SQL" button; there is no "Copy view SQL"

#### Scenario: A refusal with a view

- **GIVEN** a `query_too_expensive` refusal with `hints.view`
- **WHEN** the Query tab opens on that widget
- **THEN** the view block shows with "Copy view SQL", and the widget's own error sentence is unchanged

#### Scenario: Copy

- **WHEN** "Copy index SQL" is pressed
- **THEN** the clipboard holds exactly the `sql` of the hint, the button's status says "Copied", and no request is made

#### Scenario: Nothing to say

- **WHEN** the widget has no joins, or its answer has no `hints`
- **THEN** the section is absent and the tab is as before

#### Scenario: Text, not markup

- **GIVEN** a hint whose `sql` contains `<img src=x onerror=alert(1)>` and `</pre>`
- **WHEN** the tab renders it
- **THEN** it is shown as characters and no element is created from it

#### Scenario: Keyboard and screen reader

- **WHEN** the section is reached with the keyboard
- **THEN** the region takes focus in the tab order and scrolls with the arrow keys, the button is reachable and has a visible focus ring, the status is announced, and the heading is in the order of the tab's headings

#### Scenario: Narrow and dark

- **WHEN** the panel is 320 px wide, in light and in dark
- **THEN** there is no horizontal page scroll, the text and the buttons keep their contrast (the `a11y` job and the layout check pass), and a long line of SQL scrolls inside its region

#### Scenario: It cannot run anything

- **WHEN** the frontend source of the section is searched
- **THEN** it has no call to the API except the existing run, copy and export calls, and the only code that reads the SQL is the display and the clipboard
