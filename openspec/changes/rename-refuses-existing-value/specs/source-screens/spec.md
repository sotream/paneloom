## ADDED Requirements

### Requirement: The name field shows a refused name

When saving a rule's name is answered `409` `name_taken`, the Value rules list SHALL keep the field open with the typed text and show under it: “<name>” is already a value here. Choose another name. The line goes when the text changes. The app makes no check of its own.

#### Scenario: Refused

- **GIVEN** rules `email` and `in_app`
- **WHEN** an editor saves “email” as the name of `in_app`
- **THEN** the field stays open with the line, and the chart still shows both channels

### Requirement: Rules that share a name are marked

Each active rule of a column whose name is exactly that of another active rule of the column SHALL show: Same name as another rule. Their rows are counted together. The rules are not changed.

#### Scenario: Two rules named email

- **GIVEN** two rules named `email` stored before this change
- **THEN** both rows show the mark
