## ADDED Requirements

### Requirement: A rename cannot take a value the column has

The server SHALL refuse a `PATCH` name that another rule of the column has as its name, or that is a raw value of the column outside this rule (including another rule's spellings), with `409` `name_taken`, the message “<name>” is already a value here. Choose another name. and the issue at `/name`. Names are compared by the key of `value-variants` (case and spaces ignored). Nothing is stored.

#### Scenario: Another rule's name

- **GIVEN** rules named `email` and `in_app` on `channel`
- **WHEN** an editor renames `in_app` to ` Email `
- **THEN** the answer is `409` `name_taken` and both rules are unchanged

#### Scenario: A raw value

- **GIVEN** `channel` holds `phone`, which no rule holds
- **WHEN** the rule `in_app` is renamed to `phone`
- **THEN** the answer is `409` `name_taken`

### Requirement: A rule can return to its own spelling

A name equal to the rule's current name, or equal by key to one of the rule's own spellings, SHALL NOT be refused by the name check.

#### Scenario: Back to the spelling

- **GIVEN** the rule of `in_app` renamed to `in app`
- **WHEN** it is renamed to `in_app`
- **THEN** the answer is `200`

### Requirement: The name check never guesses

When the column's values cannot be read, the rename SHALL be refused and nothing stored: `422` `source_unreachable` for a source that cannot be read, `422` `column_too_large` for a column over the caps of the read, and `422` `column_hidden` for a hidden column. An inactive rule is compared with other rules only.

#### Scenario: Source down

- **WHEN** an editor renames a rule while the source cannot be reached
- **THEN** the answer is `422` `source_unreachable` and the name is unchanged

#### Scenario: Hidden column

- **WHEN** an editor renames a rule of a hidden column
- **THEN** the answer is `422` `column_hidden`
