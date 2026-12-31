# widget-shell Specification

## Purpose
TBD - created by archiving change add-design-system-foundations. Update Purpose after archive.

## Requirements

### Requirement: Shell frame

`WidgetShell` SHALL render one widget as a frame with fill `surface-default`, a 1 px inside border `border-default`, radius `radius-widget`, content clipped, a header, a body and, in some states, a footer. The body SHALL have `layout-widget-padding` on the sides and bottom and `space-2` on top. The shell SHALL set `--ring-offset: var(--color-surface-default)` so that the focus ring of every control inside it matches the shell's fill. Its size SHALL come from its container, not from a prop.

#### Scenario: Frame

- **WHEN** a shell is rendered in state `ready` with a body
- **THEN** the root uses only the variables above, contains the header and exactly the given body, and has no footer

#### Scenario: Ring offset

- **WHEN** a control inside the shell is focused by keyboard
- **THEN** the gap of its ring is `surface-default`

### Requirement: Header

The header SHALL be 56 px high and show the `title` on one line that truncates (text style `title`) and the `period` under it (style `axis`, tabular numbers). It SHALL show ShowQuery whenever the widget has a query, always in its label-less form (an icon button with a tooltip, whatever `columns` is, so that the label never cuts the title), and an Edit IconButton (pencil icon, label "Edit") only when `canEdit`. In state `assembling` the title SHALL stay, the period SHALL be a Skeleton bar of 96 x 10 px in a 14 px slot, and there SHALL be no actions.

#### Scenario: Narrow widget

- **WHEN** `columns` is 4 and the widget has a query
- **THEN** ShowQuery is the icon-only form with the accessible name "Show query"

#### Scenario: Any width

- **WHEN** `columns` is 4, 6 and 12 and the widget has a query
- **THEN** ShowQuery is the icon-only form with the accessible name "Show query" and no visible text in each, and a focus or hover shows its tooltip

#### Scenario: Assembling

- **WHEN** the state is `assembling`
- **THEN** the header has the title, a period skeleton and no buttons

### Requirement: States

The shell SHALL support the states `ready`, `loading`, `assembling`, `error`, `slow`, `empty` and `low_confidence`, taken as given. `ready` SHALL show exactly one body. `loading` SHALL show a ProgressBar on top and a centred StateMessage. `slow` SHALL be as `loading` with the elapsed time and a footer action "Cancel query". `assembling` SHALL show the header skeleton, a Skeleton block as the body and a footer with the progress status and step count. `error` and `empty` SHALL show a start-aligned StateMessage and one footer action each: "Retry" for `error` (an optional `errorAction` replaces it with another `secondary` button, and `null` leaves the footer out), "Widen to last 90 days" for `empty`. `low_confidence` SHALL show the body, a dashed `border-strong` frame and a footer Hint with the assumption text. Every footer action SHALL be at the right and SHALL be a `secondary` Button, except the action of `error`, which SHALL be a `ghost` Button of size `s` with a leading icon: `sparkles` for "Ask AI to fix" (an `errorAction`), `rotate-cw` for "Retry". There is no primary button inside a widget. The footer action of `slow` ("Cancel query") and of `empty` stay `secondary`. `ready` and `loading` SHALL have no footer. Show query SHALL never be in the footer.

#### Scenario: Footer action variant

- **WHEN** the state is `error`
- **THEN** the footer has one "Retry" button of the variant `ghost`, size `s`, with the `rotate-cw` icon, and no `primary` button exists in the shell
- **WHEN** the state is `empty` or `slow`
- **THEN** its footer button is `secondary`, as before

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

### Requirement: Motion

The ProgressBar SHALL be 2 px high with a `border-default` track and an `accent-fill` indicator of about 30 % width that slides left to right in 1.2 s, ease-in-out, infinitely. A Skeleton SHALL be filled with `surface-skeleton` and a band of `surface-skeleton-strong` of about 40 % width, fading to transparent, that moves left to right in 1.5 s, linearly, infinitely, synchronised across skeletons. Under `prefers-reduced-motion: reduce` the indicator SHALL be static and the shimmer off.

#### Scenario: Reduced motion

- **WHEN** the stylesheet is read for `prefers-reduced-motion: reduce`
- **THEN** it sets `animation: none` for the indicator and the shimmer

### Requirement: Token use and drift

The package stylesheets SHALL reference colours, sizes, radii, spaces, text styles and effects only through the exported variables. Every `var(--name)` they use SHALL exist in the CSS the converter generates, otherwise the test fails and names the variable and the file.

#### Scenario: A renamed token

- **WHEN** a stylesheet uses `--color-surface-sunkn`
- **THEN** the drift test fails naming `--color-surface-sunkn` and the file

### Requirement: Catalog state list

`widgetStates` in `@paneloom/catalog` SHALL list the seven states with a meaning and the shell props of each, and `docs/catalog.md` SHALL show them. Adding states SHALL NOT change the dashboard description or its version.

#### Scenario: The list

- **WHEN** `Object.keys(widgetStates)` is read
- **THEN** it is `ready`, `loading`, `assembling`, `error`, `slow`, `empty`, `low_confidence`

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

### Requirement: The empty state's title and action are props

`WidgetShell` SHALL accept `emptyTitle` (default "No rows for this period") and `emptyAction` (`{ label, onClick }`). In the `empty` state the title SHALL be `emptyTitle`, the subline `emptyDetail` when given, and the footer button `emptyAction` when given; without `emptyAction` the footer SHALL keep today's "Widen to last 90 days" with `onWiden`.

#### Scenario: Custom text and action

- **WHEN** the state is `empty` with `emptyTitle` "No leads from 1 to 28 Feb 2025", `emptyDetail` "Data covers Jan–Mar 2026" and `emptyAction` "Change period"
- **THEN** the shell shows those three texts and the button calls the action

#### Scenario: Defaults

- **WHEN** the state is `empty` with none of the new props
- **THEN** the shell is as before

### Requirement: Filter note in the header

`WidgetShell` SHALL accept `filterNote` `{ text, reasons }`. When given, the header SHALL show `text` ("Not filtered by Stage") right after the period, separated by "· ", in the period's style (`axis`, `text-subtle`), on one line cut with an ellipsis; without a period it SHALL show the note alone. The note SHALL be focusable (one tab stop) and SHALL show a `Tooltip` with every reason on its own line on hover and on keyboard focus; the reasons SHALL also be its accessible description. The shell SHALL NOT dim the widget, change its body or add an action for it.

#### Scenario: A note after the period

- **WHEN** a shell has the period "Last 90 days" and the note "Not filtered by Stage"
- **THEN** the header reads "Last 90 days · Not filtered by Stage" and the body is unchanged

#### Scenario: The reasons

- **WHEN** the note is hovered or focused with the keyboard
- **THEN** a tooltip lists the reasons, one per line

#### Scenario: No note

- **WHEN** `filterNote` is not given
- **THEN** the header is as before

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

### Requirement: A centred empty message

`WidgetShell` SHALL accept `emptyCentred`. In the `empty` state with it the title and the detail SHALL be centred horizontally and vertically in the body (text centred, the title in `body-strong`, the detail in `label`); the footer and its action SHALL be unchanged. Without it the empty state SHALL be as before.

#### Scenario: Centred

- **WHEN** the state is `empty` with `emptyCentred`, a title and a detail
- **THEN** both are centred in the body and the action is in the footer

#### Scenario: Not set

- **WHEN** `emptyCentred` is absent
- **THEN** the empty state is as before

### Requirement: Peek

`WidgetShell` SHALL accept `peek?: boolean`. While `peek` is true, the shell SHALL show a 2 px `border-strong` border drawn inside (the 1 px border plus a 1 px inset `box-shadow`), with no change of size, body or header. `peek` SHALL combine with every state, `low_confidence` included (the designer's answer to "peek in any state", #867), and keep the dashed style in `low_confidence`. `selected` SHALL win over it, and it SHALL win over hover.

`peek` SHALL add no ARIA and SHALL NOT move focus. It SHALL change over `--motion-duration-fast` with `--motion-ease-standard`. Nothing moves, so the transition is the same under `prefers-reduced-motion: reduce`.

`peek` is separate from the highlight wash (`highlight`), and both can show at once.

The canvas SHALL set `peek` on the widget whose chat change row has the pointer or keyboard focus, and only while it has it, and for about 1 s after a click or Enter on the row (see "A click on a row scrolls to its widget" of `chat-panel`). The stylesheet SHALL use token variables only.

#### Scenario: Peek

- **WHEN** `peek` is true in state `ready`
- **THEN** the computed border is 2 px of `--color-border-strong` and the widget's box is the same size as without it

#### Scenario: Peek is not selection

- **WHEN** `peek` is true and `selected` is false
- **THEN** Edit is not pressed, there is no resize handle and the border is not `text-default`

#### Scenario: Reduced motion

- **WHEN** the stylesheet is read for `prefers-reduced-motion: reduce`
- **THEN** the peek border still changes over `--motion-duration-fast`, and no rule for it uses `transform`

#### Scenario: Peek in low confidence

- **WHEN** `peek` is true in state `low_confidence`
- **THEN** the border is 2 px `border-strong` and keeps its dashed style

### Requirement: The reason of an error is always visible

In the `error` state the reason (the StateMessage text, `errorMessage` or the column or heavy-query text of `canvas`) SHALL always be visible in the widget, never only in a tooltip. It SHALL be at most two lines; when it is longer, the second line SHALL end with "…" and a tooltip SHALL hold the whole reason (it opens on hover and on keyboard focus of the text, which is focusable only when it is cut). The reason is also the accessible text of the alert, whole.

#### Scenario: A long reason

- **WHEN** an error widget's reason needs three lines at the widget's width
- **THEN** two lines show, the second ends with "…", and a tooltip shows the whole reason on hover and on focus

#### Scenario: A short reason

- **WHEN** the reason fits in two lines
- **THEN** it shows whole, with no "…" and no tooltip

### Requirement: The move grip, the drag chip and the resize handle

This extends "Header" and "Selection". With `canMove` (the canvas sets it for a person who can edit, on a canvas of 600 px or more, outside `assembling`), `WidgetShell` SHALL render a move grip: a button with the icon `GripVerticalIcon` (lucide `grip-vertical`, a new export of `icons.tsx` with its entry in the icon catalogue), 16 px, `icon-muted`, in the left padding of the header beside the title, not moving the title; its accessible name is `moveLabel` ("Move <title>" from the canvas). The grip SHALL be visible while the header is hovered on a pointer device (`hover: hover`), while it has the keyboard focus, and while the widget is dragged, and invisible otherwise, still in the tab order. The header outside its buttons SHALL be the drag handle (`onMoveStart` with the pointer event); the shell SHALL NOT start a drag from Show query, Edit, the bell or the grip's own click. With `canResize`, the 8 px square of "Selection" at the bottom right SHALL also show on hover (pointer devices only), SHALL be the resize handle (`onResizeStart`), and SHALL have a hit area of at least 16 × 16 px; it is not focusable (the keyboard resizes with the separators of the canvas). Without `canMove` and `canResize` the shell SHALL look and behave as before.

`WidgetDragChip` SHALL be a new design-system component that the pointer carries while a widget is moved: one line with the icon of the widget's type (the type icons of a change row, `icon-catalogue`: `HashIcon` for `KpiCard`, `ChartLineIcon` for `LineChart`, `ChartBarIcon` for `BarChart`, `Table2Icon` for `DataTable`; 16 px, `icon-muted`) and the widget's title (style `title`, `text-default`, one line cut with "…" at 240 px), on `surface-popover` with a 1 px `border-strong`, `radius-control`, `shadow-popover` and `space-2` / `space-3` padding, as the designer's Figma frame `WidgetDragChip` (899:5359), hidden from assistive technology (the canvas announces the move). It SHALL have stories in light and dark.

#### Scenario: Hover shows the grip

- **WHEN** an editor hovers the header of a `ready` shell with `canMove`
- **THEN** the grip is visible left of the title, the title does not move, and the corner square is shown

#### Scenario: Keyboard focus

- **WHEN** the grip gets the keyboard focus
- **THEN** it is visible with the focus ring and its name is "Move Revenue"

#### Scenario: Not for everyone

- **WHEN** a shell has neither `canMove` nor `canResize`
- **THEN** there is no grip, no hover square, and a drag on the header calls nothing

#### Scenario: The chip

- **WHEN** a `WidgetDragChip` has the title "Monthly recurring revenue by plan and region over the last year"
- **THEN** it is one line in the style `title`, cut with "…" at 240 px, on `surface-popover` with a `border-strong` border, and has no accessible text
- **WHEN** the moved widget is a bar chart, and then a table
- **THEN** the chip shows `ChartBarIcon`, and then `Table2Icon`, and never `GripVerticalIcon`

### Requirement: The peek border is quiet

Peek SHALL be a 2 px `border-default` border (1 px plus a 1 px inset shadow), in place of `border-strong`, and SHALL still win over hover. `selected` still wins over it.

#### Scenario: Peek under the pointer

- **WHEN** a peeked widget is hovered
- **THEN** its border stays `border-default`

### Requirement: A centred error message

In the `error` state the icon with the title, and the reason under them, SHALL be centred horizontally and vertically in the body, the text centred too (Figma 139:32). The footer and its action stay where they are, and “The reason of an error is always visible” still holds. This replaces “start-aligned” of “States” for `error`; `empty` is unchanged.

#### Scenario: An error

- **WHEN** a widget 4 rows high fails
- **THEN** the icon, the title and the reason are in the middle of the body and the action is at the right of the footer

#### Scenario: Two rows high

- **WHEN** a widget 160 px high fails with a reason of two lines
- **THEN** the title, both lines and the footer are visible and nothing is clipped
