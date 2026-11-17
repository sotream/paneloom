## ADDED Requirements

### Requirement: A hidden column is refused

`adapter.compile` SHALL throw a `DataError` of code `column_hidden`, with the JSON Pointer of the field as `path`, when a measure's `field`, a dimension's `field` or a filter's `field` names a column of the schema whose `redacted` is `true`. The check is made where `unknown_column` is checked (step 4, in the same order: measures, dimensions, filters), before the types are checked and before anything is built. `orderBy` and the widget's columns name aliases of those fields, so they are covered. A schema without the flag compiles as before.

#### Scenario: A dimension on a hidden column

- **WHEN** a query asks for the dimensions `id` and `note` and `note` is `redacted`
- **THEN** `compile` throws `column_hidden` with path `/dimensions/1/field`; the same query compiles when `note` is not flagged

#### Scenario: A measure and a filter

- **WHEN** a `count_distinct` of a hidden column, or a filter on one (`is_null` included), is compiled
- **THEN** `compile` throws `column_hidden` with path `/measures/0/field` or `/filters/0/field`
