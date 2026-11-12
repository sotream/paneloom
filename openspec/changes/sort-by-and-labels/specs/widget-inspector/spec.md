## ADDED Requirements

### Requirement: Sort by, with a direction toggle

The Sort field of the Settings section SHALL be a select labelled "Sort by" followed by an icon toggle for the direction (`arrow-down-wide-narrow` when descending, `arrow-up-narrow-wide` when ascending), named `Sort direction: <text>` with that text as its tooltip ("Highest first" or "Lowest first" for a measure, "Descending" or "Ascending" for a category), hidden when "Natural order" is chosen. A `BarChart` SHALL offer its measure, its category (alphabetical) and "Natural order"; a `DataTable` SHALL offer every measure and dimension and no "Natural order". Sort by SHALL write `query.orderBy` and, for a `BarChart`, `categoryOrder` as follows: a measure descending sets `orderBy` to that one entry and `categoryOrder` to `value_desc`; a measure ascending or a category in either direction sets that one entry and `natural`; "Natural order" sets `orderBy` to none and `natural`. For a `DataTable` it SHALL replace the first `orderBy` entry (keeping later entries that name another alias) and keep `props.sort` in step. The control SHALL read a stored `BarChart` with `categoryOrder` `value_desc` as its measure descending, `natural` as `orderBy[0]` or "Natural order" when there is none, and a `DataTable` as `orderBy[0]`. The pins of the field SHALL be `/query/orderBy` with `/props/categoryOrder` for a bar chart and `/query/orderBy` with `/props/sort` for a table, and the toggle shall be pressed only when all are pinned. The prop `categoryOrder` SHALL keep its two values.

#### Scenario: A bar chart sorted by its measure ascending

- **WHEN** a person chooses the measure and presses the direction toggle on a bar chart
- **THEN** one save sets `orderBy` to the measure ascending and `categoryOrder` to `natural`, pins `/query/orderBy` and `/props/categoryOrder`, and the toggle shows `arrow-up-narrow-wide` with the tooltip "Lowest first"

#### Scenario: Natural order

- **WHEN** a person chooses "Natural order"
- **THEN** `orderBy` is empty, `categoryOrder` is `natural` and the direction toggle is hidden

#### Scenario: A stored dashboard

- **WHEN** a bar chart has `categoryOrder` `value_desc` and no `orderBy`
- **THEN** the control shows the measure with the descending toggle

#### Scenario: A table

- **WHEN** a person chooses a column on a table with `orderBy` `[a desc, b asc]`
- **THEN** the first entry becomes that column and the later entry for another alias stays, and `props.sort` follows

### Requirement: The history text of an AI refine

An entry made by an AI edit SHALL read `Refined: "<request>"`; the generation entry SHALL keep `Created from "<request>"`. A Sort by change SHALL read `Set "<name>, <direction text>"` or `Set "Natural order"`, and the Choices row `Sort: <name>, <direction text>` or `Sort: Natural order`.

#### Scenario: The pair

- **WHEN** a widget was generated and then refined
- **THEN** the history shows `Refined: "<request>"` above `Created from "<request>"`

### Requirement: The focus ring shows after "Change"

A Settings control focused by "Change" (the direction line, a Title row or a Sort row) SHALL show the focus ring (the `focus-ring-surface` shape), also though the focus is programmatic and a mouse click came before; the ring SHALL go away on blur, a keyboard user's own focus ring SHALL be unchanged and a mouse click on a segment SHALL still show none.

#### Scenario: Change on the direction line

- **WHEN** an editor presses "Change" on the direction line with the mouse
- **THEN** the selected segment of "Which change is good" has focus and shows the ring, and loses it on blur
