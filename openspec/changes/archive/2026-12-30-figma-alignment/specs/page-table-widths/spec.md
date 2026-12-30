## ADDED Requirements

### Requirement: Sample values are one line

In View data each "Sample values" cell SHALL be one line cut with an ellipsis, its full text in the cell's tooltip, in place of wrapping. That column alone still gives way when the table passes the page width.

#### Scenario: A narrow window

- **WHEN** the samples of a column do not fit
- **THEN** the row stays one line, the text ends with an ellipsis and the tooltip holds it all
