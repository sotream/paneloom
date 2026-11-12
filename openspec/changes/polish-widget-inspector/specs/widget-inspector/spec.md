## MODIFIED Requirements

### Requirement: Query tab

The Query tab SHALL show, in order: "Copy for AI" (the text is fetched from the copy route on click, not on open); Assumptions with the subheading "What the AI decided on its own. Check these first." and, with none, "The AI left no notes for this widget."; Query details (Source as `name · PostgreSQL|CSV`, Period or "All time", Filters or "None", Aggregation, Grouping, Sort and Limit when not null, Result as `<rowCount> rows` plus `· first <n> rows only` when truncated); SQL (the `displaySql` of the run result, collapsed to 5 lines, with "Show full query · <n> lines" and "Show less", and a "Copy SQL" that copies `sql` from the copy route); Parameters (`$n` and value, or "No parameters."); and "This query is read-only: it runs on a read-only connection." Model and data text SHALL render as text, never HTML.

#### Scenario: Copy actions

- **WHEN** the user clicks "Copy for AI", and then "Copy SQL"
- **THEN** a `POST` to the copy route is made and the clipboard gets `forAi`, then `sql`

#### Scenario: Collapsed SQL

- **WHEN** the display SQL has 8 lines
- **THEN** 5 show, with the toggle "Show full query · 8 lines"

#### Scenario: No assumptions

- **WHEN** the widget has no assumptions
- **THEN** the empty-state sentence shows

#### Scenario: No run result

- **WHEN** the widget has no run result, or the run failed
- **THEN** SQL and Parameters show "Run the widget to see its SQL.", while details and Copy for AI still work
