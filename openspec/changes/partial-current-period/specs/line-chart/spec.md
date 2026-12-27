## ADDED Requirements

### Requirement: Several partial points at the end

When the last N points are partial, `LineChart` SHALL dash every segment from the last complete point on, draw each of the N points hollow and give each the last-period tooltip note of 'Partial bucket'. A sparkline SHALL dash the same segments.

#### Scenario: December and January

- **GIVEN** monthly points November, December and January with N = 2
- **THEN** the segments November to December and December to January are dashed and the December and January points are hollow
