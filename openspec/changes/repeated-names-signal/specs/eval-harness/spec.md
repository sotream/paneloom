## ADDED Requirements

### Requirement: The merged-names signal

In execute mode, for each `DataTable` and `BarChart` of a judged run, the runner SHALL run the widget's query again with no `limit` or `orderBy` and, for each dimension named `name` or ending in `_name`, its table's key added as a dimension. The key is the column a schema relation references, else `id`. A label of the widget's own dimensions on more than one row is a merged name. The signal SHALL change no check or outcome and SHALL never fail a run.

#### Scenario: Two customers with one name

- **WHEN** the wrong answer of `shop-customer-order-totals` (grouped by `customers.name`) runs in execute mode
- **THEN** the run has a merged name ("Dana Smith" holds ids 21 and 51), and the case's outcome and checks are the same as without the signal

#### Scenario: Grouped by the id

- **WHEN** the scripted answer of `shop-customer-order-totals` (grouped by `customers.id` and `customers.name`) runs in execute mode
- **THEN** no extra query runs for it and the run has no merged name

#### Scenario: A category is not a name

- **WHEN** a `BarChart` of `count` by a base-table column `stage` runs in execute mode
- **THEN** no extra query runs for it and the run has no merged name

#### Scenario: Static mode

- **WHEN** the wrong answer of `shop-customer-order-totals` runs in static mode
- **THEN** no extra query runs and the run has no merged name

#### Scenario: A failing extra query

- **WHEN** the extra query of a widget fails to compile or to execute
- **THEN** that widget has no merged name and the run is judged as before, never `error`

### Requirement: Merged names in the report

A case SHALL carry `mergedNames`, the number of its judged runs with at least one merged name, only when above 0. When some case has it, `toMarkdown` SHALL end with a blank line, `## Merged names` and one line per such case in report order: ``- `<case id>`: <n> of <runs> runs merge rows that share a label``. No name, value, table or column SHALL be in either.

#### Scenario: One merged run of five

- **WHEN** a case runs 5 times in execute mode and one run has a merged name
- **THEN** its `mergedNames` is 1 and the markdown ends with ``- `<case id>`: 1 of 5 runs merge rows that share a label``

#### Scenario: No merged names

- **WHEN** the scripted static run of the committed cases runs
- **THEN** no case has `mergedNames`, the markdown has no `## Merged names`, and `report.json` is byte-identical to the one before this change
