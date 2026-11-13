## ADDED Requirements

### Requirement: Three checks accept several components

The checks `has_component`, `limit_at_most` and `result_values` SHALL accept `component` as a string or a non-empty array of component names, and SHALL treat a widget as matching when its component is any of them: `has_component` counts the matching widgets, `limit_at_most` requires at least one matching widget and every one of them to have a limit at most `n`, and `result_values` compares the first matching widget. The case loader SHALL reject a `component` that is not a catalog component, an empty array, or an array on any other check. A case SHALL NOT be loosened beyond its stated component list or its `n`.

#### Scenario: Either component

- **WHEN** a case has `component` `["DataTable", "BarChart"]` and the answer has a `BarChart`
- **THEN** `has_component` passes

#### Scenario: A real error is still caught

- **WHEN** the same case has `limit_at_most` n 3 and the `BarChart` has limit 6
- **THEN** the check fails

#### Scenario: A bad case file

- **WHEN** a case has `component` `["Table"]`, `[]`, or an array on `result_scalar`
- **THEN** loading the case throws
