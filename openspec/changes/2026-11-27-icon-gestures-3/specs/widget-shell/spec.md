## MODIFIED Requirements

### Requirement: Selection

`selected` SHALL be a boolean prop that combines with every state. When it is true:

- the border SHALL be 2 px `text-default`, drawn inside: the 1 px border plus a 1 px inset `box-shadow`, so the widget does not change size. The dashed style is kept in `low_confidence`;
- there SHALL be no ring;
- the Edit IconButton SHALL be `expanded` (`editExpanded` defaults to `selected`);
- an 8 px resize handle SHALL appear at the bottom right: `surface-default`, a 1 px `text-default` border, `radius-mark`.

The shell's border SHALL follow one ladder, the heavier step winning:

1. default: 1 px `border-default`;
2. hover: 1 px `border-strong`, colour only, for a person who can edit (`canEdit`), on pointer devices only (`hover: hover`), with the default cursor;
3. peek: 2 px `border-strong`, see "Peek";
4. selected: 2 px `text-default`.

Hover and peek SHALL change over `--motion-duration-fast` with `--motion-ease-standard`. In `assembling` the header SHALL stay the skeleton header without actions, selected or not, because there is nothing to show or edit before the query is done.

#### Scenario: Selected

- **WHEN** `selected` is true in state `ready`
- **THEN** the border colour is `text-default` with a 1 px inset `text-default` shadow, there is no ring, Edit has `aria-expanded="true"` and no `aria-pressed`, and the handle is present
- **WHEN** `selected` is false
- **THEN** none of these is present

#### Scenario: The ladder

- **WHEN** one `ready` widget is shown at each step
- **THEN** the border is 1 px `border-default`, then 1 px `border-strong` (hovered, `canEdit`), then 2 px `border-strong` (`peek`), then 2 px `text-default` (`selected`)
- **WHEN** a widget is both `peek` and `selected`
- **THEN** it shows the `selected` border

### Requirement: Accessible header parts

`WidgetShell` SHALL render its title as a heading element, level 2 by default and level 2, 3 or 4 through `titleLevel`, with the classes and the look it has as a paragraph. It SHALL take `showQueryLabel` and `editLabel` and use them as the accessible names of the Show query and Edit buttons, keeping "Show query" and "Edit" when they are not given. It SHALL set `aria-expanded` on Show query from `queryOpen`, on Edit from `editExpanded` and on the bell from its `expanded`, and, when `inspectorId` is given, `aria-controls` with that id on all three: they open and close the inspector panel, so they are disclosures, and none of them has `aria-pressed`. `accent-wash` SHALL mark each of them while its `aria-expanded` is `true` (Show query on the Query tab, Edit on the Edit tab, the bell on the Alerts tab), and no other control of the header SHALL use it. With `queryDisabled` the shell SHALL render Show query with the native `disabled` attribute instead of leaving it out; `hasQuery` false still leaves it out. The error state SHALL put its message in an element with `role="alert"`; no other state SHALL.

#### Scenario: Two widgets on a page

- **WHEN** two shells have the titles "Leads" and "Revenue" and the label props "Show query of Leads" and "Show query of Revenue"
- **THEN** the page has two buttons with those two names, and each title is a level 2 heading

#### Scenario: Expanded state

- **WHEN** `queryOpen` is true
- **THEN** Show query has `aria-expanded="true"` and the `accent-wash` background; with `queryOpen` false it has `"false"` and no wash; without the prop it has no `aria-expanded`

#### Scenario: Three disclosures

- **WHEN** `inspectorId` is "pl-inspector", `canEdit` is true, an alert bell is shown, and `editExpanded` is true
- **THEN** Show query, Edit and the bell each have `aria-controls="pl-inspector"` and an `aria-expanded` attribute, none has `aria-pressed`, and only Edit has the wash

#### Scenario: Disabled before a result

- **WHEN** `hasQuery` and `queryDisabled` are true
- **THEN** a Show query button exists and is disabled; with `hasQuery` false there is none

#### Scenario: The error is announced

- **WHEN** the state is `error`
- **THEN** the message is inside an element with `role="alert"`, and a `ready` shell has no element with that role

### Requirement: Table toggle in the header

`WidgetShell` SHALL accept `tableToggle` `{ table, chart, onClick }`: `table` is true while the table is shown, `chart` is `"BarChart"` or `"LineChart"`. When given, the header actions SHALL show first an icon button that shows the action, not the state: while the chart is shown it has the `table-2` icon, the accessible name and the tooltip "Show as table"; while the table is shown it has the chart icon of the widget (`chart-column` for `BarChart`, `chart-line` for `LineChart`, Lucide 1.72.0 geometry), the name and the tooltip "Show as chart". The icon is `TableChartIcon` (see `controls`): the two icons morph into each other on press. The button SHALL have no `aria-pressed`, no `aria-expanded` and no `accent-wash`: it is a plain button whose label changes. Without `tableToggle` the header SHALL be as before. The button SHALL have no menu. The shell does not know which widget it is on beyond the chart type it is given.

#### Scenario: The chart is shown

- **WHEN** `tableToggle` is `{ table: false, chart: "LineChart" }`
- **THEN** the button is named "Show as table", its tooltip says the same, its icon is the table state of `TableChartIcon`, and it has no `aria-pressed`

#### Scenario: The table is shown

- **WHEN** `tableToggle` is `{ table: true, chart: "BarChart" }`, and again with `"LineChart"`
- **THEN** the button is named "Show as chart" and its icon is the bars, and then the line, of `TableChartIcon`

#### Scenario: Between Show query and Edit

- **WHEN** a shell has `tableToggle`, Show query and Edit
- **THEN** the toggle comes before Show query and Edit in the header actions (the order of "First in the header"), and it exposes no `aria-pressed`

#### Scenario: First in the header

- **WHEN** a shell has `tableToggle`, the bell, Show query and Edit
- **THEN** the table toggle is first, then a divider, then the bell, Show query and Edit

#### Scenario: Not given

- **WHEN** `tableToggle` is absent
- **THEN** the header actions are as before
