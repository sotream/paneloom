## MODIFIED Requirements

### Requirement: Widget content fits its row

Nothing in a widget SHALL be clipped or leave its box. The box keeps the height of "Grid placement" whatever the data; the content gives way, the row does not. The shell SHALL take the box's height, not its content's. A note is shown whole or, when it is cut, whole in its tooltip or popover, with at least `--layout-widget-padding` under the last note (a KPI 2 rows high: `kpi-card`). A taller widget only gives more room.

#### Scenario: A line chart with two notes

- **GIVEN** a `LineChart` 6 × 4 (336 px high) on a canvas of 1040 px with the notes "Last month is partial · data until 25 Mar" and "9 of 3,436 rows have no MRR, $"
- **THEN** the widget is 336 px high, the notes (28 px and 20 px, the geometry of #1106) are fully inside it with 20 px under the last one, the chart is 194 px high above them (body 336 − 2 − 56 − 8 − 20 = 250; 250 − 56 = 194), and the next line starts 16 px under the widget

#### Scenario: A table with two notes

- **GIVEN** a `DataTable` 12 × 5 (424 px high) with 40 rows, its own note "40 rows" and the data note "1,100 of 1,500 rows have no Amount, $"
- **THEN** the widget is 424 px high, the scroll area (body 424 − 86 = 338, less the 56 px of two notes: 282 px) holds every row under a sticky header and scrolls, with no "Show all", both notes are visible and whole below it, and scrolling to the last row moves neither note

#### Scenario: A KPI with a badge and two notes

- **GIVEN** a `KpiCard` 3 × 2 (160 px high) in `low_confidence` with the notes "9 of 3,436 rows have no Amount" and "Ticket no repeats: 400 rows, 380 distinct"
- **THEN** the widget is 160 px high, the note "Low confidence · <reason>" is under the change row, which ends with "+2 notes", no footer hint is drawn, no part of the card is outside its box, and the next line starts 16 px under it

#### Scenario: A narrow row

- **GIVEN** a canvas of 400 px, where every widget is a line of its own, and the three widgets above
- **THEN** each is as high as at 1040 px (336, 424 and 160 px), the same parts are fully inside, and no widget's box touches the next one (16 px between them)

#### Scenario: A narrow KPI

- **GIVEN** a `KpiCard` 3 × 2 at a canvas of 880 px with the inspector open (the card is about 207 px wide) and the same badge and notes
- **THEN** a note longer than two lines is cut with an ellipsis at the end, the card is still 160 px high, and the popover of "+2 notes" holds every note whole

#### Scenario: The data changes

- **WHEN** a filter changes a chart from no note to two notes, then to none
- **THEN** the widget's box, and the position of every other widget, do not change, and only the chart's height does

#### Scenario: Taller by hand

- **WHEN** the person makes the 6 × 4 chart of the first scenario 6 × 6 high
- **THEN** the chart gets the extra height, the notes keep their geometry and stay at the bottom, and nothing else moves
