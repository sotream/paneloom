## ADDED Requirements

### Requirement: Opening line

`forAi` SHALL start with one fixed opening line (default: "Help me understand and check this dashboard widget. Its query and schema are below; no data is included."), for every role including `viewer`. Everything after it SHALL stay as the existing requirement says; the line SHALL be a constant next to the text builder.

#### Scenario: Editor text

- **WHEN** an editor calls the copy route
- **THEN** `forAi` starts with the opening line and the rest is unchanged

#### Scenario: Viewer text

- **WHEN** a viewer calls the copy route
- **THEN** `forAi` starts with the opening line and has no request lines
