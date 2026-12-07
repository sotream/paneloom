## MODIFIED Requirements

### Requirement: The date range filter on the canvas

A `Filter` with `control: "date_range"` SHALL be drawn in the `FilterBar` as a `DateRangeFilter` showing the Filter's label and, with no value, "Per widget" in `text-subtle`; the two date inputs SHALL be gone. A preset SHALL be resolved in the browser from the local calendar date and sent as `from` and `to`; "Per widget" SHALL send no value. The value SHALL be view state (not saved, not in the URL). The caption "Data covers" SHALL come from the Filter's run `dataBounds`. "Applies to N of M widgets" and "Reset" SHALL count and clear a date range as any filter. A widget the filter replaced the period of SHALL show the range in its header period, in its period-outside-data state and in its Query details Period row, from `applied[].period`, not from its stored query; a widget that was skipped SHALL show "Not filtered by <label>".

#### Scenario: Per widget

- **WHEN** no date value is chosen
- **THEN** the trigger reads "Per widget" and every widget keeps the period the AI chose

#### Scenario: Last 7 days

- **WHEN** a person chooses "Last 7 days" on 26 Mar 2026
- **THEN** the request carries `{ from: "2026-03-20", to: "2026-03-26" }`, the widgets with a period show "20 – 26 Mar 2026" in their header and the bar reads "Applies to N of M widgets"

#### Scenario: A range outside the data

- **WHEN** the range ends before the data starts
- **THEN** the widgets show the empty state "This period is outside the data" with the data's bounds

#### Scenario: A widget without a date

- **WHEN** a widget has no period and no column of the Filter's
- **THEN** its header says "Not filtered by <label>" and its data is unchanged

#### Scenario: Reset

- **WHEN** a person presses "Reset"
- **THEN** the date filter reads "Per widget" and the widgets return to their own periods
