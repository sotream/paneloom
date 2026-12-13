## ADDED Requirements

### Requirement: Spelling entries name the column of an assumption

A widget SHALL accept an optional `spellings`: at most 6 entries `{ "assumption": <integer>, "column": <string> }`, no other key, where `assumption` is the index of one of the widget's `assumptions` (0 or more, below their count), each index at most once, and `column` is 1 to 64 characters of the safe text of the catalog and names a column key of one of the widget's tables. Only a model SHALL write it, and only for an assumption that is about how the spellings of a column's values are counted or merged. It SHALL NOT be pinnable, and a widget saved without it, with every dashboard saved before this change, SHALL stay valid at version 1. An entry whose index is out of range, repeated, or whose column is not a string, SHALL fail validation at `/spellings/<index>` with the other validation issues; the repair prompt names it like any other issue. `spellings` does not change what the assumption says, only lets the code know its column (`widget-inspector`, “The Query tab lists Choices”).

#### Scenario: A valid entry

- **WHEN** a widget has two assumptions and `spellings` `[{"assumption":1,"column":"city"}]`
- **THEN** the widget validates

#### Scenario: An index out of range

- **WHEN** a widget has one assumption and `spellings` names `"assumption": 1`
- **THEN** validation fails and names `/spellings/0/assumption`

#### Scenario: Too many, or a repeated index

- **WHEN** `spellings` has 7 entries, or two entries with the same `assumption`
- **THEN** validation fails and names `/spellings` or `/spellings/1/assumption`

#### Scenario: An old widget

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is valid at version 1, and its assumptions are all listed in Choices as before

#### Scenario: An entry for a column that is not hidden or merged

- **WHEN** an entry names a column that has no rule
- **THEN** the widget validates, and the assumption is listed in Choices (nothing is hidden without an active rule)
