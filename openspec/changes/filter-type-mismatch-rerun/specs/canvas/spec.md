## MODIFIED Requirements

### Requirement: Dashboard filters run on the server

The canvas SHALL NOT narrow fetched rows in the browser for a dashboard filter. When a filter's value changes it SHALL wait 300 ms after the last change, then re-run every non-`Filter` widget the filter targets (all of them when it has no `targets`), passing every current non-empty choice as `filters`, in layout order and at most 4 at a time, aborting a run of such a widget that is still in flight first. A widget a former run reported as skipped for that filter with `column_not_in_table` or `column_hidden` SHALL NOT be re-run for it, because those reasons do not depend on the value; a widget skipped with `type_mismatch` SHALL be re-run whenever the value changes, because that reason depends on the value. A `Filter` widget's own options SHALL come from its own run, which does not take filters. A widget whose last result lists a chosen filter as skipped SHALL be marked as not affected by it (the designer's mark; until it exists a `DataNote` line "<label> does not apply to this widget"). "Applies to N of M widgets" SHALL count the targets whose last result has the filter in `applied`, and SHALL NOT show before a value is chosen. The choices SHALL stay view state (not saved, not stored). A failed re-run (`429`, timeout) SHALL show the widget's error state with Retry, never the old rows under the new filter; Retry SHALL use the current choices. A `multiselect` SHALL NOT offer the no-value option.

#### Scenario: A KPI follows the filter

- **WHEN** the person picks "Pro" in a plan filter and a KPI on the same table has no `plan` column in its result
- **THEN** after 300 ms the KPI is run with `filters: [{ filterId, value: "Pro" }]` and shows the filtered count, and the control says it applies to it

#### Scenario: A burst of changes

- **WHEN** the person changes the value three times within 300 ms
- **THEN** one batch of runs happens, with the last value

#### Scenario: A change while a run is in flight

- **WHEN** a widget's run is still in flight and the value changes again
- **THEN** that run is aborted and the widget is run again with the new value

#### Scenario: A widget the filter does not affect

- **WHEN** a widget's table has no column of the filter
- **THEN** it is marked as not affected, keeps its data, and later changes of that filter do not re-run it

#### Scenario: A value that does not fit the column

- **WHEN** a filter on a number column is skipped for a widget with `type_mismatch` for the value "abc" and the person then picks "20"
- **THEN** the widget is run again with "20" and the filter is applied

#### Scenario: Rate limited

- **WHEN** a re-run answers `429`
- **THEN** that widget shows its error state with the rate-limit sentence and Retry, and the other widgets keep the data of their own successful runs
