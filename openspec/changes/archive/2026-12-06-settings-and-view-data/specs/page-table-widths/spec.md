## MODIFIED Requirements

### Requirement: At most one fill column

A table SHALL have at most one fill column, and only where the content is long running text. The fill column SHALL take the width that the other columns leave, and SHALL NOT be narrower than the minimum of a text column. The fill columns are: Samples in View data (none when sample values are off), and Event in Activity. Alerts, Reports, Webhooks and Access tokens have none.

#### Scenario: View data with samples

- **GIVEN** View data with sample values on
- **THEN** Column, Hide from model and Type are as wide as their content, Samples is the fill column and takes the rest of the content width

#### Scenario: Activity

- **WHEN** Activity is open on a wide window
- **THEN** Event takes the spare width and no other column does

#### Scenario: A list page has no fill

- **WHEN** Alerts, Reports or Webhooks is open on a wide window
- **THEN** no column takes spare width

### Requirement: A table without a fill column does not stretch

A table without a fill column SHALL be as wide as its columns and SHALL sit at the start of the content, at its left edge, and SHALL NOT stretch to the container.

#### Scenario: View data without samples

- **GIVEN** View data with sample values off, in a 1200 px content area
- **THEN** the table has three columns (Column, Hide from model, Type), is as wide as they are (not 1200 px), and its left edge is the content's left edge

#### Scenario: Reports

- **WHEN** Reports is open in a 1200 px content area
- **THEN** "Daily ops" is next to its Schedule column, not 500 px from it, and the table ends at its last column

### Requirement: Tables of one kind on a page share widths

Tables of the same kind stacked on one page SHALL share column widths, computed from the longest value in each column across all of them, so that columns line up between the sections. This applies to View data, one table per source table. The shared width of a column SHALL be the width the first requirement gives for the longest value over all the tables.

#### Scenario: Two tables line up

- **GIVEN** a source with a table "orders" whose longest column name is 12 characters and a table "customer_events" whose longest is 30
- **THEN** the Column column of both tables has the same width, the one for the longer, and the Hide from model and Type columns line up as well

#### Scenario: Sample values switch

- **WHEN** sample values are turned off
- **THEN** the widths are computed again from the three columns that remain and the tables still share them
