## MODIFIED Requirements

### Requirement: A column is as wide as its content

A column of a page table (View data, Activity, Alerts, Reports, Webhooks, and Access tokens once it is a table) SHALL be as wide as its longest value, header included, plus its cell padding, within a minimum and a maximum (design.md). A name-like column SHALL be at most 280 px wide and the text past that SHALL wrap, never cut with an ellipsis. One column is fixed instead: the Event column of Activity is 400 px wide, whatever its content, and its text past that wraps.

#### Scenario: Width of the content

- **GIVEN** a Webhooks table whose longest Destination is "Ops channel" over "hooks.example.test"
- **THEN** the Destination column is as wide as the longer of the two lines, its header and that text plus padding, and not wider

#### Scenario: A long name wraps

- **GIVEN** an alert named with 80 characters
- **THEN** its column is 280 px wide, the name wraps onto a second line inside it, nothing is cut with an ellipsis, and the row grows to hold the lines

#### Scenario: The header counts

- **GIVEN** a column whose header "Last value" is longer than every value in it
- **THEN** the column is as wide as the header

### Requirement: At most one fill column

A table SHALL have at most one fill column, and only where the content is long running text. The fill column SHALL take the width that the other columns leave, and SHALL NOT be narrower than the minimum of a text column. The only fill column is Samples in View data (none when sample values are off). Activity (its Event column is 400 px), Alerts, Reports, Webhooks and Access tokens have none. A fixed width is not a fill: sizing Event to its content is not done either, because the table's width would change when older events load.

#### Scenario: View data with samples

- **GIVEN** View data with sample values on
- **THEN** Column, Hide from model and Type are as wide as their content, Samples is the fill column and takes the rest of the content width

#### Scenario: Activity

- **WHEN** Activity is open on a wide window
- **THEN** Event is 400 px wide, no column takes the spare width, and the table is as wide as its columns

#### Scenario: A list page has no fill

- **WHEN** Alerts, Reports or Webhooks is open on a wide window
- **THEN** no column takes spare width
