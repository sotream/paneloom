## ADDED Requirements

### Requirement: A long line wraps

The SQL in the Query tab SHALL keep the line breaks of the display form and SHALL wrap a line that is longer than the panel, so no part of it is cut at the right edge.

#### Scenario: A long line

- **WHEN** the display SQL has a line longer than the inspector is wide
- **THEN** the line continues on the next row inside the panel and the panel does not scroll sideways
