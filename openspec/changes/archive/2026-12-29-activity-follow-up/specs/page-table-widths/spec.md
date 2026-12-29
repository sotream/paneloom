## MODIFIED Requirements

### Requirement: A column is as wide as its content

A column of a page table (View data, Alerts, Reports, Webhooks, Access tokens) SHALL be as wide as its longest value, header included, plus cell padding, within a minimum and a maximum. A name-like column SHALL be at most 280 px wide and longer text SHALL wrap, never cut with an ellipsis. Activity is the exception: its columns are fixed (`activity-log` "Fixed columns of the Activity table").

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

A table SHALL have at most one fill column, which takes the width the other columns leave. The fill columns are Samples in View data (none when sample values are off), for long running text, not narrower than a text column's minimum, and Event in Activity, which takes what its fixed neighbours leave. Alerts, Reports, Webhooks and Access tokens have none.

#### Scenario: View data with samples

- **GIVEN** View data with sample values on
- **THEN** Column, Hide from model and Type are as wide as their content, Samples is the fill column and takes the rest of the content width

#### Scenario: Activity

- **WHEN** Activity is open on a wide window
- **THEN** Event takes the width the fixed columns leave in the 960 px frame

#### Scenario: A list page has no fill

- **WHEN** Alerts, Reports or Webhooks is open on a wide window
- **THEN** no column takes spare width
