## ADDED Requirements

### Requirement: A pin on one column's polarity

`PINNED_PATH` SHALL also accept `/props/columns/<field>/polarity`, where `<field>` is an alias. The validator SHALL accept such a path only on a `DataTable` that has a column of type `delta` with that `field`, and otherwise report `invalid_value` at `/pinned/<k>`. `editWidget` SHALL restore a pinned column polarity after an AI edit: the candidate's column with that `field` gets the old polarity (or none), and the path is listed in `restored` when the candidate had changed it; when the candidate no longer has that column as a `delta` column, the pin SHALL be dropped from the widget's `pinned`. The dashboard version SHALL NOT change, the limit of 8 pins and the other paths SHALL be unchanged, and `docs/catalog.md` and the generated JSON schema SHALL state the new path.

#### Scenario: A table with two delta columns

- **WHEN** a person pins the polarity of "Total vs average" and the AI then edits the widget and flips both polarities
- **THEN** the first polarity is back to the person's value and is listed in `restored`, and the second keeps the AI's value

#### Scenario: A path that names no delta column

- **WHEN** `pinned` has `/props/columns/rate/polarity` and the widget has no delta column `rate`, or is a `KpiCard`
- **THEN** validation fails with `invalid_value` at its `/pinned/` index

#### Scenario: The column is gone

- **WHEN** the AI edit removes the column that had the pin
- **THEN** the pin is not kept and the widget stays valid

#### Scenario: Old documents

- **WHEN** a dashboard without such a path is validated
- **THEN** the result is unchanged
