## ADDED Requirements

### Requirement: Tabs

`Tabs` SHALL follow the WAI-ARIA tabs pattern: `tablist`, `tab`, `tabpanel`, a panel labelled by its tab, a roving tabindex. ArrowLeft and ArrowRight SHALL move and activate, wrapping at the ends; Home and End SHALL go to the first and last tab.

#### Scenario: Wrap

- **WHEN** focus is on the last tab and ArrowRight is pressed
- **THEN** the first tab is selected and its panel is shown

#### Scenario: Home and End

- **WHEN** Home, then End, is pressed
- **THEN** the first, then the last tab is selected

### Requirement: Inspector panel

`InspectorPanel` SHALL show a header with title, meta line and a close button labelled `Close <title>`, and SHALL call `onClose` on `Esc` from anywhere inside. In mode `sheet` it SHALL be a modal `dialog` that traps focus and moves focus inside; in `push` and `overlay` it SHALL be `complementary`, labelled by the title, not modal, with no scrim and no focus trap. The panel is 400 px wide and full height.

#### Scenario: Escape

- **WHEN** `Esc` is pressed inside the panel
- **THEN** `onClose` is called

#### Scenario: Sheet

- **WHEN** the mode is `sheet`
- **THEN** the panel is a `dialog` with focus inside it

#### Scenario: Overlay

- **WHEN** the mode is `overlay`
- **THEN** the panel is not modal and the canvas stays in the tab order

### Requirement: Copy button

`CopyButton` SHALL call `getText`, write the result to the clipboard and show the `check` icon and "Copied" for 2000 ms in a `role="status"`. When `navigator.clipboard` is missing or the write rejects it SHALL show "Could not copy. Select the text and copy it by hand." and SHALL NOT show "Copied" or throw.

#### Scenario: Copied

- **WHEN** `getText` resolves and the clipboard accepts it
- **THEN** "Copied" shows, and is gone after 2 s

#### Scenario: Clipboard denied

- **WHEN** the clipboard write rejects, or `navigator.clipboard` is undefined
- **THEN** the fixed sentence shows and "Copied" does not

### Requirement: Selection and modes

"Show query" SHALL open the panel on Query; "Edit with AI" SHALL open it on Edit. The source widget SHALL have the `selected` state and the opener `aria-pressed="true"`. Clicking another widget, or its Show query or Edit button, while open SHALL switch the panel to that widget and keep the tab. Close or `Esc` SHALL return focus to the opener. By viewport: ≥ 1024 `push` (the canvas shrinks by 400), 640–1023 `overlay`, below 640 `sheet`. The header meta SHALL read `<component label> · <period or "All time">`. A viewer SHALL have no Edit tab. The Edit tab SHALL hold the existing `EditForm` unchanged.

#### Scenario: Open and switch

- **WHEN** the user opens "Show query of X" and then clicks widget Y
- **THEN** the Query tab is selected, the opener has `aria-pressed`, and the heading changes to Y

#### Scenario: Focus returns

- **WHEN** `Esc` is pressed
- **THEN** the panel closes and focus is on the opener

#### Scenario: Viewer

- **WHEN** the role is `viewer`
- **THEN** there is no Edit tab and no "Edit with AI" button

#### Scenario: Modes

- **WHEN** the viewport is 1280, 800 and 375
- **THEN** the panel is `push`, `overlay` and a `dialog`

### Requirement: Grid by canvas width

Grid columns SHALL follow the canvas width, not the viewport: ≥ 960 gives 12, 600–959 gives 6, below 600 gives 1. The 6-column and 1-column placements stay as they are.

#### Scenario: Breakpoints

- **WHEN** the canvas is 1040, 880 and 500 wide
- **THEN** the grid has 12, 6 and 1 columns

#### Scenario: Panel open at 1440

- **WHEN** the viewport is 1440 and the panel is open
- **THEN** the canvas is 1040 wide and keeps 12 columns with no horizontal scroll

### Requirement: Query tab

The Query tab SHALL show, in order: "Copy for AI" (the text is fetched from the copy route on click, not on open); Assumptions with the subheading "What the AI decided on its own. Check these first." and, with none, "The AI left no notes for this widget."; Query details (Source as `name · PostgreSQL|CSV`, Period or "All time", Filters or "None", Aggregation, Grouping, Sort and Limit when not null, Result as `<rowCount> rows` plus `· first <n> rows only` when truncated); SQL (collapsed to 5 lines, with "Show full query · <n> lines" and "Show less", and a "Copy SQL" that copies `sql` from the copy route); Parameters (`$n` and value, or "No parameters."); and "This query is read-only: it runs on a read-only connection." Model and data text SHALL render as text, never HTML.

#### Scenario: Copy actions

- **WHEN** the user clicks "Copy for AI", and then "Copy SQL"
- **THEN** a `POST` to the copy route is made and the clipboard gets `forAi`, then `sql`

#### Scenario: Collapsed SQL

- **WHEN** the SQL has 7 lines
- **THEN** 5 show, with the toggle "Show full query · 7 lines"

#### Scenario: No assumptions

- **WHEN** the widget has no assumptions
- **THEN** the empty-state sentence shows

#### Scenario: No run result

- **WHEN** the widget has no run result, or the run failed
- **THEN** SQL and Parameters show "Run the widget to see its SQL.", while details and Copy for AI still work

### Requirement: Change an assumption or polarity

Each assumption SHALL have a "Change" button, hidden for a viewer, that opens the Edit tab with `Change this: "<sentence>". Instead: ` prefilled. A KPI card SHALL also show a "Direction" row (`Higher is better`, `Lower is better`, `Neutral`) with a "Change" select that saves `props.polarity` and adds `/props/polarity` to `pinned` through `PUT /dashboards/{id}` with `baseVersion`; on `409` it SHALL reload the dashboard and show the fixed conflict sentence.

#### Scenario: Assumption

- **WHEN** an editor clicks "Change" on an assumption
- **THEN** the Edit tab opens with the prefilled instruction

#### Scenario: Polarity pinned

- **WHEN** an editor selects `Lower is better`
- **THEN** the `PUT` body has `props.polarity` and `pinned` including `/props/polarity`

#### Scenario: Conflict

- **WHEN** the `PUT` answers `409`
- **THEN** the dashboard reloads and the conflict sentence shows

#### Scenario: Viewer

- **WHEN** the role is `viewer`
- **THEN** no "Change" button is shown, and "Copy for AI" still works

### Requirement: Widget changes while open

When the open widget is removed (an AI edit, "Undo last change", a delete elsewhere) the panel SHALL close and focus SHALL go to the canvas `h1`. When its dashboard version changes the copy texts SHALL be fetched again, and an older version's SQL SHALL NOT be shown.

#### Scenario: Removed

- **WHEN** the open widget no longer exists after a reload
- **THEN** the panel closes and focus is on the `h1`

#### Scenario: Version change

- **WHEN** an applied edit raises the version by one
- **THEN** the next copy fetches again
