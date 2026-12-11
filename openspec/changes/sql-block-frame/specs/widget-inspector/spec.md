## MODIFIED Requirements

### Requirement: Query tab

The Query tab SHALL show, in order: "Copy for AI" (the text is fetched from the copy route on click, not on open); Assumptions with the subheading "What the AI decided on its own. Check these first." and, with none, "The AI left no notes for this widget."; Query details (Source as `name · PostgreSQL|CSV`, Period or "No date limit", the Date column (a row under Period, only when there is a period), Filters or "None", Aggregation, Grouping, Sort and Limit when not null, Result as `<rowCount> rows` plus `· first <n> rows only` when truncated); SQL (the `displaySql` of the run result in a scroll region, collapsed to 5 lines, with "Show full query · <n> lines" and "Show less", and a "Copy SQL" that copies `sql` from the copy route: a ghost `s` button with the `copy` icon, with no border, because it is secondary to "Copy for AI", which keeps its border); Parameters (`$n` and value, or "No parameters."); and "This query is read-only: it runs on a read-only connection." Model and data text SHALL render as text, never HTML.

#### Scenario: Copy SQL is ghost

- **WHEN** the Query tab is open
- **THEN** "Copy SQL" is a ghost `s` button with the `copy` icon and "Copy for AI" is a secondary button

#### Scenario: Copy actions

- **WHEN** the user clicks "Copy for AI", and then "Copy SQL"
- **THEN** a `POST` to the copy route is made and the clipboard gets `forAi`, then `sql`

#### Scenario: The SQL scrolls, never breaks a word

- **WHEN** a display SQL line is longer than the panel
- **THEN** the line wraps at a space (an identifier such as `ariel_product_metrics` is never split), the SQL block has a `border-default` frame and no edge shadow, only a single token longer than the panel scrolls sideways, and the block is a `region` named "Query text" with `tabindex="0"` that takes the keyboard focus and shows a visible focus ring

#### Scenario: Collapsed SQL

- **WHEN** the display SQL has 8 lines
- **THEN** 5 show, with the toggle "Show full query · 8 lines"

#### Scenario: No assumptions

- **WHEN** the widget has no assumptions
- **THEN** the empty-state sentence shows

#### Scenario: No run result

- **WHEN** the widget has no run result, or the run failed
- **THEN** SQL and Parameters show "Run the widget to see its SQL.", while details and Copy for AI still work

#### Scenario: The Query details dates

- **WHEN** the Query tab opens for a widget whose period is a `between` from 2026-02-01 to 2026-03-31 on `created_at`
- **THEN** Query details has Period "1 Feb – 31 Mar 2026" and, under it, Date column "Created at"; for a widget with no period it has Period "No date limit" and no Date column row
