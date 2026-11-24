## MODIFIED Requirements

### Requirement: Tooltip on icon-only buttons

`IconButton` SHALL show a Tooltip with the text of its `aria-label`, unless it has a `tooltip` prop, which is shown instead. `ShowQuery` without a label SHALL show the tooltip "Show query" whatever its accessible name is ("Show query for Leads"), so that a voice command that reads the visible text works.

#### Scenario: Icon button

- **WHEN** an `IconButton` has `aria-label` "Edit" and is focused from the keyboard
- **THEN** a tooltip "Edit" is shown

#### Scenario: Show query

- **WHEN** an icon-only `ShowQuery` with the accessible name "Show query for Leads" is focused from the keyboard
- **THEN** the tooltip reads "Show query"
