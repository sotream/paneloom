## MODIFIED Requirements

### Requirement: TableCell

`TableCell` SHALL be 32 px high with `space-2` padding and one line that truncates, with the full value in a `Tooltip` on hover and on focus. The types SHALL be `text` (`text-default`, start), `number` (tabular figures, `text-default`, end, used for number, currency, percent and date, the unit living in the header), `threshold` (a number over the limit: `TriangleAlert` and the value in `data-semantic-threshold`, no fill), `missing` ("—" in `text-subtle`, end) and `delta` (the existing `Delta` with the comparison hidden). A cell with no previous period SHALL show a `none` delta. There SHALL be no `muted` type.

#### Scenario: A number

- **WHEN** a `number` cell has the value "4,820"
- **THEN** it is right-aligned with tabular figures and the header carries the unit

#### Scenario: A missing value

- **WHEN** a cell has no value
- **THEN** it shows "—" in `text-subtle`, right-aligned

#### Scenario: A long text

- **WHEN** a text value does not fit the column
- **THEN** it is cut with an ellipsis and its full text is in a Tooltip, and it does not wrap

### Requirement: Column widths

`columnWidths` SHALL give number, currency, percent, date and delta columns the width of their content, estimated as 7 px per character of the longest of the header label (plus 20 px for the sort arrow) and the formatted values of the rows shown, plus 16 px of padding, and clamped to 72 to 120 px. It SHALL share the width that remains among the text columns, the first text column getting twice the share of each other text column and every text column at least 120 px. When columns are hidden for width, the widths SHALL be computed for the columns that remain. When the shown columns need less than the width, the text columns SHALL take the spare width by the same shares, and when there is no text column the first column SHALL take it, so the table fills its width.

#### Scenario: Content columns

- **WHEN** a number column's longest value is 5 characters and its header is "MRR, $"
- **THEN** its width is the estimated width of the longer of the two plus padding, between 72 and 120 px

#### Scenario: Two text columns

- **WHEN** two text columns share 600 px
- **THEN** the first gets 400 px and the second 200 px

#### Scenario: The minimum

- **WHEN** a text column's share would be under 120 px
- **THEN** it is 120 px, and columns are hidden by priority until the rest fit

#### Scenario: Few columns

- **WHEN** a table has three columns in a widget wider than they need
- **THEN** the text columns stretch and the table fills the width

### Requirement: Rows and columns that fit

`visibleRowCount` SHALL return floor((body height − 32 − 8 − 28) / 32), never below 0. `columnWidths` SHALL keep at most 8 columns and SHALL hide columns until the content columns plus 120 px for each text column fit the width: priority 3 first, then 2, the rightmost of a priority first, and NEVER priority 1 for width. When more than 8 columns are priority 1 the cap SHALL drop the rightmost of them. The hidden count SHALL be available for the note summary.

#### Scenario: A table 8 wide and 6 high

- **WHEN** the body height is 340 px
- **THEN** 8 rows fit

#### Scenario: A narrow widget

- **WHEN** the columns do not fit the width
- **THEN** priority 3 columns are hidden first, then priority 2, and the priority 1 columns stay whatever the width, and the note says how many columns are hidden

### Requirement: The table measures its container

`DataTable` SHALL use the `width` it is given, and when none is given SHALL measure its container and lay out again when the container changes. Where measuring is not available it SHALL show every column at its minimum width.

#### Scenario: A resized widget

- **WHEN** the container becomes narrower
- **THEN** the columns are computed again and the note's hidden count follows
