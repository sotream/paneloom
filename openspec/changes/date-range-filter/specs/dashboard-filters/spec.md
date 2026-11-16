## MODIFIED Requirements

### Requirement: A date range replaces the widget's period

A filter whose `control` is `date_range` SHALL, for a widget it applies to, replace the widget's period instead of being added to its conditions. When the widget has a period (`periodOf` of its query), the `between` filter that is that period SHALL be removed and the range SHALL be applied on the widget's period column (`between [from, to]`, or `gte`/`lte` for a range with one end); the widget's other conditions SHALL stay. When the widget has no period and its table has the Filter's own column and that column is a date or timestamp, the range SHALL be added on that column. Otherwise the widget SHALL be skipped with the reason `column_not_in_table`. The reasons `not_a_target`, `column_hidden` and `type_mismatch` SHALL come first in the existing order. `dashboardFilters.applied` of a filter that replaced a period SHALL carry `period: { field, from, to }`, the range that ran (ISO days) and its column. The stored widget SHALL NOT change; the wire format of the request SHALL NOT change.

#### Scenario: A widget with a period

- **WHEN** a widget has `created_at between 2025-10-01 and 2025-12-31` and a date range 2026-03-02 to 2026-03-22 is applied
- **THEN** the query that runs has `created_at between 2026-03-02 and 2026-03-22` and no condition for the old period, its other conditions are unchanged, and `applied[0].period` is `{ field: "created_at", from: "2026-03-02", to: "2026-03-22" }`

#### Scenario: The widget's column, not the Filter's

- **WHEN** the Filter is on `closed_at` and the widget's period is on `created_at`
- **THEN** the range is applied on `created_at`

#### Scenario: A widget without a period

- **WHEN** a widget has no period and its table has the Filter's column `created_at`
- **THEN** the range is added on `created_at` and `applied[0]` has no `period`

#### Scenario: A widget without a date

- **WHEN** a widget has no period and no column of the Filter's name
- **THEN** it is skipped with `column_not_in_table` and its header says "Not filtered by <label>"

#### Scenario: An open-ended range

- **WHEN** a value has only `from`
- **THEN** the period is replaced by `gte from` on the widget's period column

#### Scenario: The stored dashboard

- **WHEN** a date range is applied and the dashboard is read
- **THEN** every widget still has its own period
