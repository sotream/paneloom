## MODIFIED Requirements

### Requirement: Grid placement

The canvas SHALL render each widget as a `section` with an accessible name equal to its `props.title` (or `props.label` for a `Filter`), drawn in rows: the canvas reads the stored layout with `layoutRows` and draws each row with `rowLines` at the canvas width (`layout-rules` "Rows of a layout" and "Lines at a narrow width"), not the viewport width. Each line SHALL be a block of its own, its widgets side by side in the proportions of their `w` and filling the canvas width, with `--layout-gutter` between widgets and between lines; the row unit, gutter and padding come from `--layout-row-unit`, `--layout-gutter` and `--layout-widget-padding`. The widgets of a line SHALL have the same height, exactly `h × --layout-row-unit + (h − 1) × --layout-gutter` for the line's `h` (a line of KPI cards only is 2 rows, 160 px, when the row is drawn in several lines), and SHALL NOT grow with their content; the body of a widget fits its content to that height as it does today at 12 columns. The height SHALL NOT depend on the canvas width, except through the lines of a row. From 600 px of canvas width a row is drawn in one line when every widget fits its minimum width, otherwise in two or more; below 600 px every widget is a line of its own. This replaces the 6-column grid between 600 and 959 px (`ceil(w / 2)`), which is gone. The DOM order SHALL be the reading order of the rows (row by row, left to right) at every width, so the reading and tab order match what is drawn. Drawing SHALL NOT change the stored layout.

#### Scenario: Wide

- **GIVEN** the fixture `crm-overview` (`leads-total` and `leads-per-month` start at row 0, `leads-by-stage` and `recent-leads` at row 4) on a canvas of 1040 px
- **THEN** the first line holds "Leads total" and "Leads per month" in the proportion 3 to 9, both 336 px high; the second holds "Leads by stage" and "Recent leads" at 6 to 6, both 424 px high; and the DOM order is `leads-total`, `leads-per-month`, `leads-by-stage`, `recent-leads`

#### Scenario: Tablet and phone

- **GIVEN** the same dashboard on canvases of 800 px and 400 px
- **THEN** at 800 px "Leads total" is a line of its own, 160 px high, "Leads per month" the next line, 336 px high, and the second row one line; at 400 px every section is a line of its own; the order is unchanged

#### Scenario: Breakpoints by canvas width

- **WHEN** the canvas is 1040, 880 and 500 px wide
- **THEN** at 1040 and 880 px the rows are drawn side by side (four KPI cards in one line), and at 500 px every widget is a line of its own

#### Scenario: A 6×4 widget is 336 px high in every column mode

- **GIVEN** a row of two charts with `h` 4
- **WHEN** the canvas is 1040 px wide (one line), 610 px wide (two lines) and 500 px wide (one column)
- **THEN** each chart is 336 px high in each case, and its content does not make it taller

## ADDED Requirements

### Requirement: Moving a widget by hand

A person who can edit (`canEdit`) SHALL be able to move a widget with a mouse or a trackpad (`(hover: hover) and (pointer: fine)`) on a canvas of 600 px or more, by dragging its header anywhere except its buttons; a drag starts after the pointer has moved 4 px, so a click still selects. A widget in state `assembling`, a `Filter` and every widget of a viewer SHALL NOT move. While moving:

- the pointer carries a `WidgetDragChip` with the widget's title (`widget-shell` "The move grip, the drag chip and the resize handle");
- the widget's place stays as an empty box of its size on `surface-sunken`, radius `radius-widget`, with nothing in it;
- a 4 px `text-default` line shows where the widget will land: upright inside a row (before a widget or after the last), flat between two rows, above the first or below the last (a new row). A row of four other widgets shows no upright line. The line SHALL follow the place that the pointer is nearest to;
- Escape SHALL cancel: the widget goes back, nothing is saved. Releasing the pointer with no line shown (outside the canvas) SHALL also change nothing.

Dropping SHALL apply `moveWidget` (`layout-rules` "Moves and resizes"): within the same row the sizes stay; into another row both rows take the default widths and at least the default height; between rows the widget makes a new row of its own. The canvas SHALL draw the result at once and save it (see "A layout change is saved into the current version"). No widget's query SHALL run again for a move.

#### Scenario: Into the next row

- **GIVEN** an editor on a canvas of 1040 px with a row of three charts and a row with one table
- **WHEN** they drag the header of the second chart and drop it on the upright line after the table
- **THEN** the first row has two charts at 6 and 6, the second the table and the chart at 6 and 6, both rows keep at least their default height, and no widget runs its query

#### Scenario: The buttons are not a handle

- **WHEN** the pointer goes down on Show query or Edit in the header and moves
- **THEN** no drag starts

#### Scenario: Escape

- **WHEN** the person presses Escape while dragging
- **THEN** the widget is back where it was and no save is sent

#### Scenario: A full row

- **WHEN** the pointer passes over a row of four other widgets
- **THEN** no upright line is shown in it, and the flat lines above and below it still are

#### Scenario: A viewer or a touch screen

- **WHEN** the person is a viewer, or uses a touch screen only, or the canvas is 500 px wide
- **THEN** a drag on the header moves nothing and no grip is shown

### Requirement: Resizing a widget by hand

For a person who can edit, with a mouse or a trackpad, on a canvas of 600 px or more, the square in the bottom right corner of a widget (`widget-shell`) SHALL be shown on hover and while the widget is selected, and dragging it SHALL change the widget's width against its right neighbour and the height of its row, by `resizeWidget` (`layout-rules` "Moves and resizes"): steps of 1/12 of the row's width and of one row unit, a minimum width of 2/12 for a KPI card and 3/12 for the rest, a minimum height of 2 rows for a row of KPI cards and 3 for the rest (4 with a LineChart of several measures), and a maximum height of 8 rows. For the last widget of a row the corner changes the height only. The gaps SHALL work too: dragging the gutter between two widgets of a line changes their widths, and the gutter under a row changes its height; a double click on a gutter SHALL restore the default (the default widths of the row, or its default height). When a row is drawn in several lines, only its height can be changed: the corner changes the height only and the gutters between its widgets are not handles. The pointer SHALL show `ew-resize` over a width gutter, `ns-resize` over a height gutter and `nwse-resize` over the corner (`ns-resize` where the corner changes the height only). The rows SHALL follow the pointer while it moves; Escape SHALL cancel; releasing SHALL save. No query SHALL run again for a resize, and a widget whose body depends on its size (a bar chart's top rows, a table's rows) SHALL draw again for the new size from the result it has.

#### Scenario: Wider by the corner

- **GIVEN** a row of two charts at 6 and 6, `h` 4, on a canvas of 1040 px
- **WHEN** the editor drags the first chart's corner two columns to the right and one row down
- **THEN** the row is 8 and 4, 5 rows high, and is saved once on release

#### Scenario: The last widget

- **WHEN** the editor drags the corner of the last widget of a row sideways
- **THEN** the widths do not change; dragging it down changes the row's height

#### Scenario: A gap

- **WHEN** the editor drags the gutter between two KPI cards, and later double-clicks it
- **THEN** their widths change by whole columns, and the double click gives the row its default widths

#### Scenario: Limits

- **WHEN** the editor makes a KPI card narrower than 2 columns, a chart narrower than 3, a row of KPI cards lower than 2 rows, and a row higher than 8
- **THEN** each stops at its limit

#### Scenario: A row in two lines

- **WHEN** a row of four KPI cards is drawn in two lines on a canvas of 760 px
- **THEN** the gutters between the cards are not handles, the corner changes the row's height only, and the gutter under the row changes it too

### Requirement: Moving and resizing by keyboard

For a person who can edit, on a canvas of 600 px or more, the move grip of each widget SHALL be a button with the accessible name "Move <title>", in the tab order before the header's other buttons and shown while it has the focus. With the focus on it, Left and Right SHALL move the widget one place within its row (nothing at either end); Up SHALL move a widget that shares its row into a new row of its own just above, and a widget alone in its row to the end of the row above (a new row above that one when it has four); Down SHALL do the same towards the row below, at the start of that row. Each step applies `moveWidget`, keeps the focus on the grip, and is announced in a polite live region: "<title>: row <r>, place <p> of <n>.". The gutter between two widgets of a line and the gutter under each row SHALL be `role="separator"` elements in the tab order, after the widget they follow: a width separator has `aria-orientation="vertical"`, the accessible name "Width of <left title> and <right title>", `aria-valuenow` the left widget's `w`, `aria-valuemin` and `aria-valuemax` its bounds against the neighbour and `aria-valuetext` "<w> of 12 columns"; Left and Right change it by one column. A height separator has `aria-orientation="horizontal"`, the name "Height of row <r>", `aria-valuenow` the row's `h`, its bounds, and `aria-valuetext` "<h> rows"; Up and Down change it by one row. On a separator, Enter SHALL restore the default, as a double click does. A row drawn in several lines has no width separators. Keyboard changes are saved after 500 ms with no further key (one save for a series of steps).

#### Scenario: Moving with the arrows

- **GIVEN** a row of a KPI card and a chart, and a row of a table
- **WHEN** the editor focuses "Move Revenue" on the KPI card and presses Right, then Down, within 500 ms
- **THEN** the KPI card is after the chart, then alone in a new row between the two rows; the live region says "Revenue: row 2, place 1 of 1." and one save is sent

#### Scenario: A width separator

- **WHEN** the editor tabs to "Width of Revenue and Orders" and presses Right twice
- **THEN** its `aria-valuetext` goes from "6 of 12 columns" to "8 of 12 columns" and the widths change

#### Scenario: No handles for a viewer

- **WHEN** the person is a viewer
- **THEN** there is no "Move" button and no separator on the canvas

### Requirement: A layout change is saved into the current version

A move or a resize SHALL be saved with `PUT /api/v1/dashboards/:id/layout` (`dashboards-api` "Save the layout into the current version"): the layout of every widget written by `toLayout` from the rows as drawn, with the `version` and `layoutRevision` the canvas shows. It SHALL add no version: Version history shows no new row, and Undo of a chat turn and the widget's History are unchanged. Saves SHALL go one at a time, each with the `layoutRevision` of the answer before; a change made while a save is on its way is sent after it. On `409` `version_conflict` the canvas SHALL load the dashboard again, draw the stored layout and show the fixed sentence "The dashboard changed in the meantime, so your change was not saved. Try again." where the conflict sentence of a settings change shows. On any other failure the canvas SHALL go back to the last saved layout and show "The layout wasn’t saved. Try again.". The first move or resize of a dashboard stored before this change saves the whole layout in rows, which is the first time its stored layout changes.

#### Scenario: One save, no version

- **GIVEN** a dashboard at version 7, `layoutRevision` 0
- **WHEN** the editor moves a widget
- **THEN** one `PUT .../layout` is sent with `baseVersion` 7 and `layoutRevision` 0, the answer has `version` 7 and `layoutRevision` 1, and Version history has the same rows as before

#### Scenario: Two editors

- **GIVEN** two editors show the same dashboard at version 7, `layoutRevision` 0
- **WHEN** the first moves a widget and then the second resizes one
- **THEN** the first save is `200`, the second is `409`, the second editor sees the first editor's layout and the conflict sentence, and nothing of the second change is stored

#### Scenario: A failed save

- **WHEN** the save fails with a network error
- **THEN** the widgets go back to the last saved layout and "The layout wasn’t saved. Try again." shows
