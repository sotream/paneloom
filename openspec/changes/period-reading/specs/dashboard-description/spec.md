## ADDED Requirements

### Requirement: The model's reading of a period

A widget other than a Filter MAY carry `periodReading` `{ said, chose }`, each 1 to 40 characters of text, that a model writes when the request names a period that can be read in more than one way: `said` quotes the person's words and `chose` is the reading ("February" and "2025"). Only a model writes it. It SHALL be validated as text like the other model-written fields (no instruction, no control characters) and SHALL NOT carry a value from the data. A person's change of the period in the Query tab SHALL remove it from that widget. Its absence SHALL change nothing.

#### Scenario: A reading

- **WHEN** a widget has `periodReading: { said: "February", chose: "2025" }`
- **THEN** it is valid

#### Scenario: Too long

- **WHEN** `said` has 41 characters
- **THEN** the widget is invalid with the issue at `/periodReading/said`

#### Scenario: A person changes the period

- **WHEN** a person saves a new period for the widget
- **THEN** the saved widget has no `periodReading`
