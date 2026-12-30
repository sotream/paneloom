# page-table-widths Specification

## Purpose
TBD - created by archiving change table-column-widths. Update Purpose after archive.

## Requirements

### Requirement: A column is as wide as its content

A column of a page table (View data, Alerts, Reports, Webhooks, Access tokens) SHALL be as wide as its longest value, header included, plus cell padding, within a minimum and a maximum. A name-like column SHALL be at most 280 px wide and longer text SHALL wrap, never cut with an ellipsis. Activity is the exception: its columns are fixed (`activity-log` "Fixed columns of the Activity table"). Column and Hide from model of View data are at least 160 and 128 px.

#### Scenario: Width of the content

- **GIVEN** a Webhooks table whose longest Destination is "Ops channel" over "hooks.example.test"
- **THEN** the Destination column is as wide as the longer of the two lines, its header and that text plus padding, and not wider

#### Scenario: A long name wraps

- **GIVEN** an alert named with 80 characters
- **THEN** its column is 280 px wide, the name wraps onto a second line inside it, nothing is cut with an ellipsis, and the row grows to hold the lines

#### Scenario: The header counts

- **GIVEN** a column whose header "Last value" is longer than every value in it
- **THEN** the column is as wide as the header

### Requirement: A two-line cell is measured by its longer line

A cell with two lines (a name and a secondary line under it) SHALL be measured by the longer of the two lines, and each line SHALL wrap on its own at the column's maximum.

#### Scenario: The secondary line is longer

- **GIVEN** a Destination cell "Ops" over "hooks.example.test"
- **THEN** the column is as wide as "hooks.example.test" plus padding

#### Scenario: The time zone under a schedule

- **GIVEN** a Reports row with the schedule "Mon, Tue, Wed, Thu, Fri, Sat at 08:30" over "America/Argentina/Buenos_Aires"
- **THEN** the Schedule column is as wide as the longer line, the first line is on one line, and the second wraps after `_` or `/` only if it is wider than 280 px

### Requirement: At most one fill column

A table SHALL have at most one fill column, which takes the width the other columns leave: only Event in Activity, which takes what its fixed neighbours leave. View data has none: Samples is as wide as its longest value. Alerts, Reports, Webhooks and Access tokens have none.

#### Scenario: View data with samples

- **GIVEN** View data with short sample values
- **THEN** every column is as wide as its content and the table is narrower than the page

#### Scenario: Activity

- **WHEN** Activity is open on a wide window
- **THEN** Event takes the width the fixed columns leave in the 960 px frame

#### Scenario: A list page has no fill

- **WHEN** Alerts, Reports or Webhooks is open on a wide window
- **THEN** no column takes spare width

### Requirement: A table without a fill column does not stretch

A table without a fill column SHALL be as wide as its columns, start at the left edge of the content and SHALL NOT stretch to the container. Its width is at least 560 px and at most 960 px (`app-navigation` "Table width"); View data's at most the width of its page.

#### Scenario: View data without samples

- **GIVEN** View data with sample values off, in a 1200 px content area
- **THEN** the table has three columns (Column, Hide from model, Type), is as wide as they are (not 1200 px), and its left edge is the content's left edge

#### Scenario: Reports

- **WHEN** Reports is open in a 1200 px content area
- **THEN** "Daily ops" is next to its Schedule column, not 500 px from it, and the table ends at its last column

### Requirement: Identifiers wrap after an underscore

A snake_case table or column name SHALL wrap after `_`: the design system SHALL set `<wbr>` after each underscore of an identifier. It SHALL NOT break inside a word and SHALL NOT truncate.

#### Scenario: A long column name

- **GIVEN** the column "customer_lifetime_value_usd_total" in a column narrower than its text
- **THEN** it breaks only after an underscore (customer_ / lifetime_ / value_usd_total as the width allows), and its text is whole

#### Scenario: A name that fits

- **GIVEN** the column "id"
- **THEN** it is on one line with no break

### Requirement: Tables of one kind on a page share widths

Tables of the same kind stacked on one page SHALL share column widths, computed from the longest value in each column across all of them, so that columns line up between the sections. This applies to View data, one table per source table. The shared width of a column SHALL be the width the first requirement gives for the longest value over all the tables.

#### Scenario: Two tables line up

- **GIVEN** a source with a table "orders" whose longest column name is 12 characters and a table "customer_events" whose longest is 30
- **THEN** the Column column of both tables has the same width, the one for the longer, and the Hide from model and Type columns line up as well

#### Scenario: Sample values switch

- **WHEN** sample values are turned off
- **THEN** the widths are computed again from the three columns that remain and the tables still share them

### Requirement: Overflow keeps today's behaviour

When the content is wider than its container the table SHALL behave as it does today: a page table scrolls horizontally inside its container with the page not scrolling, the narrow jobs table keeps hiding Checks and Sends below 900 px and more columns below 640 px (`app-navigation` / `alert-components`), and a widget `DataTable` keeps dropping columns by priority.

#### Scenario: A narrow window

- **WHEN** View data is open at 375 px and its columns are wider than the window
- **THEN** the table scrolls horizontally inside its container and the page itself has no horizontal scroll

#### Scenario: The narrow jobs table

- **WHEN** Alerts is open at 800 px
- **THEN** Checks and Sends to are hidden as before

### Requirement: Widget tables are out of scope

The table inside a widget SHALL follow the rule of this capability for its widths, with one difference: a value past 280 px SHALL be cut with an ellipsis and its full text SHALL be in a tooltip, never wrapped, because a widget table's rows are 32 px high (`data-table` "Column widths", "A canvas table draws only the rows in view"). The widths of a widget table SHALL be computed once per result from the whole result. A widget has a fixed size; its table scrolls inside it. This change SHALL NOT change the page tables above.

#### Scenario: A table widget

- **GIVEN** a `DataTable` widget with three columns in a wide card
- **THEN** each column is as wide as its longest value, header included, within 72 and 280 px, the table is as wide as its columns and does not fill the card, as in `data-table` "Column widths"

#### Scenario: A long value in a widget

- **GIVEN** a widget table with a value of 80 characters
- **THEN** its column is 280 px wide, the value ends with an ellipsis on one line, and the full text is in its tooltip

### Requirement: Sample values is as wide as its longest value

In View data, "Sample values" SHALL be as wide as the longest cell of that column across the source's tables, with no 280 px cap. When the table would pass the page width, that column alone SHALL give way and its text wraps; each value is still cut at 40 characters. In a window too narrow for 120 px of samples the table scrolls inside its frame.

#### Scenario: Short samples

- **WHEN** the longest samples cell is "Kyiv, Lviv, Odesa"
- **THEN** the table is not stretched to 1200 px

#### Scenario: Long samples

- **WHEN** a cell holds three values of 40 characters and the page is narrower than the table
- **THEN** the table is as wide as the page and that cell wraps

### Requirement: Sample values are one line

In View data each "Sample values" cell SHALL be one line cut with an ellipsis, its full text in the cell's tooltip, in place of wrapping. That column alone still gives way when the table passes the page width.

#### Scenario: A narrow window

- **WHEN** the samples of a column do not fit
- **THEN** the row stays one line, the text ends with an ellipsis and the tooltip holds it all
