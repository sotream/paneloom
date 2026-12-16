## MODIFIED Requirements

### Requirement: A table without a fill column does not stretch

A table without a fill column SHALL be as wide as its columns and SHALL sit at the start of the content, at its left edge, and SHALL NOT stretch to the container. Its width is at least 560 px and at most 960 px ("Table width" of `app-navigation`).

#### Scenario: View data without samples

- **GIVEN** View data with sample values off, in a 1200 px content area
- **THEN** the table has three columns (Column, Hide from model, Type), is as wide as they are (not 1200 px), and its left edge is the content's left edge

#### Scenario: Reports

- **WHEN** Reports is open in a 1200 px content area
- **THEN** "Daily ops" is next to its Schedule column, not 500 px from it, and the table ends at its last column

