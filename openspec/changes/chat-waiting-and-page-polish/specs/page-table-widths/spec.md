## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Sample values is as wide as its longest value

In View data, "Sample values" SHALL be as wide as the longest cell of that column across the source's tables, with no 280 px cap. When the table would pass the page width, that column alone SHALL give way and its text wraps; each value is still cut at 40 characters. In a window too narrow for 120 px of samples the table scrolls inside its frame.

#### Scenario: Short samples

- **WHEN** the longest samples cell is "Kyiv, Lviv, Odesa"
- **THEN** the table is not stretched to 1200 px

#### Scenario: Long samples

- **WHEN** a cell holds three values of 40 characters and the page is narrower than the table
- **THEN** the table is as wide as the page and that cell wraps
