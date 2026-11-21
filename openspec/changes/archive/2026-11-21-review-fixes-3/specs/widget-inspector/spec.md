## MODIFIED Requirements

### Requirement: Copy button

`CopyButton` SHALL be a secondary button by default and SHALL take `variant` `"ghost"`, which draws it as a ghost button with no border (the `copy` icon stays); in both it SHALL call `getText`, write the result to the clipboard and show the `check` icon and "Copied" for 2000 ms in a `role="status"`. When `navigator.clipboard` is missing or the write rejects it SHALL show "Could not copy. Select the text and copy it by hand." and SHALL NOT show "Copied" or throw.

#### Scenario: Copied

- **WHEN** `getText` resolves and the clipboard accepts it
- **THEN** "Copied" shows, and is gone after 2 s

#### Scenario: Ghost

- **WHEN** a `CopyButton` is rendered with `variant` "ghost" and `size` "sm"
- **THEN** it is a ghost `s` button with the `copy` icon and no border, and copies and shows "Copied" as above

#### Scenario: Clipboard denied

- **WHEN** the clipboard write rejects, or `navigator.clipboard` is undefined
- **THEN** the fixed sentence shows and "Copied" does not

### Requirement: Query tab

The Query tab SHALL show, in order: "Copy for AI" (the text is fetched from the copy route on click, not on open); Assumptions with the subheading "What the AI decided on its own. Check these first." and, with none, "The AI left no notes for this widget."; Query details (Source as `name · PostgreSQL|CSV`, Period or "All time", Filters or "None", Aggregation, Grouping, Sort and Limit when not null, Result as `<rowCount> rows` plus `· first <n> rows only` when truncated); SQL (the `displaySql` of the run result, collapsed to 5 lines, with "Show full query · <n> lines" and "Show less", and a "Copy SQL" that copies `sql` from the copy route: a ghost `s` button with the `copy` icon, with no border, because it is secondary to "Copy for AI", which keeps its border); Parameters (`$n` and value, or "No parameters."); and "This query is read-only: it runs on a read-only connection." Model and data text SHALL render as text, never HTML.

#### Scenario: Copy SQL is ghost

- **WHEN** the Query tab is open
- **THEN** "Copy SQL" is a ghost `s` button with the `copy` icon and "Copy for AI" is a secondary button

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

### Requirement: The Query tab lists Choices

The Query tab SHALL show a "Choices" section (it was "Assumptions") with the subtitle "What AI decided and what you set. Check these first.", listing in this order the widget's stored assumptions, its generated direction lines and one row "<field label>: <value>" for every pinned field that the Settings section can set (Title, Sort) and that is not a direction; a pinned direction SHALL be the direction line, not a second row. The rows SHALL be one list on `surface-sunken` with `radius-control`, a 1 px `border-default` and a divider between rows, the look of the History list of the Edit tab. Each row SHALL have a `ChoiceSource` badge before its "Change" button. The source SHALL be taken from the pinned list: a path in `pinned` is the person's (`you`), including a pin pressed on an unchanged AI value, otherwise the AI's; the AI's assumptions are always the AI's; a direction line follows the pin of `/props/polarity` or of its column's `/props/columns/<field>/polarity`. For a person's choice the badge SHALL read "You" when the person is the caller, otherwise "Set by <label>", and "Set by a person" when the server knows no actor. "Change" SHALL be on every row for editors only: on an assumption it opens the Edit tab with the AI field prefilled, on any other row it opens the Edit tab with the matching Settings field focused. With no row the section SHALL say "Nothing to check here.".

#### Scenario: A mixed widget

- **WHEN** a KPI card has one assumption, an unpinned direction and a pinned title "Won leads"
- **THEN** the rows are the assumption (AI), "Direction unclear: a rise is not marked as good or bad" (AI) and "Title: Won leads" (You), each with its badge and, for an editor, "Change"

#### Scenario: A pinned direction

- **WHEN** `/props/polarity` is pinned and the direction is "Lower is better"
- **THEN** the direction line "Lower is better" has the source "You" and there is no separate "Which change is good" row

#### Scenario: A table with two delta columns

- **WHEN** only the first delta column's polarity is pinned
- **THEN** its line is "You" and the second column's line is "AI"

#### Scenario: Another person's choice, for a viewer

- **WHEN** a viewer opens the Query tab and the title was pinned by a person named Ana
- **THEN** the row's badge reads "Set by Ana" and there is no "Change"

#### Scenario: No known actor

- **WHEN** the pin comes from a version with no recorded actor
- **THEN** the badge reads "Set by a person"

#### Scenario: Change opens the right field

- **WHEN** an editor presses "Change" on "Title: Won leads"
- **THEN** the Edit tab opens with the Title field focused, and on an assumption it opens with the AI field prefilled

#### Scenario: The look of the list

- **WHEN** the Choices section shows two rows
- **THEN** they are in one box with `surface-sunken` background and `radius-control` corners, with a 1 px `border-default` divider between them, as the History list is
