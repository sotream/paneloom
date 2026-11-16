# widget-pinning Specification

## Purpose
TBD - created by archiving change add-pinned-widget-fields. Update Purpose after archive.

## Requirements

### Requirement: The pinned field

A widget SHALL accept an optional `pinned`: a list of at most 8 distinct paths, each either `/query/orderBy` or `/props/<key>` where `<key>` is a prop its component accepts. Any other path, a duplicate, a ninth entry, or a prop the component does not accept SHALL be rejected with the path of the entry. A dashboard saved without `pinned` SHALL stay valid at version 1.

#### Scenario: A valid pin

- **WHEN** a KpiCard has `pinned` `["/props/polarity"]`
- **THEN** the widget validates

#### Scenario: A pin the component cannot have

- **WHEN** a LineChart has `pinned` `["/props/polarity"]`
- **THEN** validation fails and names `/pinned/0`

#### Scenario: A path outside the closed set

- **WHEN** `pinned` has `/layout` or `/query/measures`
- **THEN** validation fails

#### Scenario: An old dashboard

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is valid at version 1

### Requirement: Only people set pins

The model SHALL NOT set or change `pinned`. A generation SHALL remove `pinned` from every widget the model wrote, and an edit SHALL keep the widget's previous `pinned` whatever the model's answer holds. A person SHALL set and remove pins by saving the dashboard.

#### Scenario: The model writes a pin

- **WHEN** a generated widget carries `pinned`
- **THEN** the stored widget has none

#### Scenario: A person pins a field

- **WHEN** a dashboard is saved with `pinned` `["/props/title"]` on a widget
- **THEN** the new version holds the pin, and a revert to an older version brings back that version's pins

### Requirement: An AI edit keeps pinned fields

When the model replaces a widget, the system SHALL put every pinned path back to the value it had before the edit, or remove it if it was absent, before the answer is validated. The edit result SHALL list in `restored` the pinned paths whose value the answer had changed, as paths only, and SHALL give an empty list when none changed. If the restored widget is not valid, the issues SHALL go to the repair call, and if the repair also fails the edit SHALL fail and leave the widget as it was.

#### Scenario: The model changes a pinned title

- **WHEN** `/props/title` is pinned and the model's answer has another title
- **THEN** the stored widget has the pinned title and `restored` is `["/props/title"]`

#### Scenario: The model keeps the pin

- **WHEN** the answer leaves every pinned path as it was and changes another field
- **THEN** the other change is stored and `restored` is empty

#### Scenario: A pinned absence

- **WHEN** `/props/polarity` is pinned and the widget has no `polarity`, and the answer adds one
- **THEN** the stored widget has no `polarity`

#### Scenario: The restore makes the widget invalid

- **WHEN** the answer changes the component to one that does not accept a pinned prop
- **THEN** the issues go to the repair call, and if it fails too the edit fails and the widget is unchanged

### Requirement: Pins are not carried to a new generation

A generated dashboard SHALL have no pinned fields. Pins SHALL stay in the versions of the dashboard they were set on.

#### Scenario: Regenerate

- **WHEN** a person generates a dashboard again from the same source
- **THEN** the new dashboard has no `pinned` on any widget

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
