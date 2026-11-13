## MODIFIED Requirements

### Requirement: Dashboard filters run on the server

The canvas SHALL NOT narrow fetched rows in the browser for a dashboard filter. When a filter's value changes it SHALL wait 300 ms after the last change, then re-run every non-`Filter` widget the filter targets (all of them when it has no `targets`), passing every current non-empty choice as `filters`, in layout order and at most 4 at a time, aborting a run of such a widget that is still in flight first. A widget a former run reported as skipped for that filter with `column_not_in_table` or `column_hidden` SHALL NOT be re-run for it, because those reasons do not depend on the value; a widget skipped with `type_mismatch` SHALL be re-run whenever the value changes, because that reason depends on the value. A `Filter` widget's own options SHALL come from its own run, which does not take filters. A widget whose last result lists a chosen filter as skipped with `column_not_in_table`, `column_hidden` or `type_mismatch` SHALL show "Not filtered by <label>" in its header (several: the labels in filter order, joined by ", ") through the `WidgetShell` filter note, while that filter has a value, with a tooltip of one reason per filter: "No <label> column in this table", "<label> is a <date|number|text|yes/no> here, the filter is a <list|date range>" and "<label> isn’t in this widget’s data" (U+2019), said for `column_hidden`, which the server sets only for a redacted column. A skip with `not_a_target` SHALL show nothing. The widget SHALL NOT be dimmed and the body SHALL NOT get a note line for it. "Applies to N of M widgets" SHALL count the targets whose last result has the filter in `applied`, and SHALL NOT show before a value is chosen. The choices SHALL stay view state (not saved, not stored). A failed re-run (`429`, timeout) SHALL show the widget's error state with Retry, never the old rows under the new filter; Retry SHALL use the current choices. A `multiselect` SHALL NOT offer the no-value option.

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

- **WHEN** a widget's table has no column of the filter and the filter has a value
- **THEN** its header reads "<period> · Not filtered by <label>", a tooltip says "No <label> column in this table", it keeps its data and is not dimmed, and later changes of that filter do not re-run it

#### Scenario: Two filters

- **WHEN** two chosen filters, Stage and Owner, are both skipped for a widget
- **THEN** the header reads "· Not filtered by Stage, Owner" and the tooltip has two lines

#### Scenario: The value is cleared

- **WHEN** the filter's value is cleared
- **THEN** the note is gone

#### Scenario: A widget left out of the targets

- **WHEN** the filter's `targets` do not include a widget
- **THEN** the widget shows no note

#### Scenario: A value that does not fit the column

- **WHEN** a filter on a number column is skipped for a widget with `type_mismatch` for the value "abc" and the person then picks "20"
- **THEN** the widget is run again with "20" and the filter is applied and the note is gone

#### Scenario: A list on a date column

- **WHEN** a list filter "Stage" is skipped for a widget with `type_mismatch` and `columnType` "date"
- **THEN** the tooltip says "Stage is a date here, the filter is a list"

#### Scenario: The counts agree

- **WHEN** a filter targets 5 widgets and 3 of them show the note for it
- **THEN** the control says "Applies to 2 of 5 widgets"

#### Scenario: Rate limited

- **WHEN** a re-run answers `429`
- **THEN** that widget shows its error state with the rate-limit sentence and Retry, and the other widgets keep the data of their own successful runs

#### Scenario: A redacted column

- **WHEN** the filter's column is redacted for the widget's table (`column_hidden`) and the filter has a value
- **THEN** the header reads "<period> · Not filtered by <label>" and the tooltip says "<label> isn’t in this widget’s data"

#### Scenario: A column that exists but is not shown

- **WHEN** the filter's column is in the table but the widget's result does not list it, and it is not redacted
- **THEN** the filter is applied (listed in `applied`), the widget has no note, and the rows are narrowed by the server
