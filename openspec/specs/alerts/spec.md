# alerts Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

### Requirement: What an alert watches

An alert SHALL name a dashboard and one widget of it that is a `KpiCard` or a `LineChart`; any other component (`BarChart`, `DataTable`, `Filter`) SHALL be `422` `not_alertable`, and a widget id that is not in the dashboard's current version `404` `widget_not_found`. The widget SHALL be run as stored, with no dashboard filter, through `executeWidget` with kind `alert` and no extra aggregates. The value SHALL be read by `readingNumber` of `@paneloom/catalog`: when the query has a time bucket the rows are sorted by that alias ascending; the value is the named `measure` (an alias of the query; default the first measure; a `KpiCard` has one) of the last row, or, for a `LineChart` with `point: "previous"`, of the row before the last (`point` defaults to `last`; `measure` and `point` are for a `LineChart` only, and for a `KpiCard` each is `400` at its path, because a card shows exactly the last row's one measure). The value SHALL be a finite number; a text, date or other value is the error class `not_numeric`. A result with `truncated` true SHALL be the error class `truncated`. A widget that was removed, changed to a component that is not alertable, or that lost the named measure SHALL be the error class `widget_gone`, `not_alertable` or `measure_gone` at the next fire.

#### Scenario: A KPI card and a line chart

- **GIVEN** a `KpiCard` over `count(*)` with value 1240, and a `LineChart` of `revenue` per day whose last two rows are 100 (2026-11-16) and 80 (2026-11-17)
- **WHEN** alerts are created on them with `point` absent and `point: "previous"`
- **THEN** the values read are 1240, and 80 and 100 for `last` and `previous`

#### Scenario: Not alertable

- **WHEN** an alert is created on a `DataTable`, a `BarChart` and a `Filter` widget
- **THEN** each is `422` `not_alertable` and nothing is stored

#### Scenario: A measure that is not a number

- **GIVEN** a `KpiCard` whose measure is `max(created_at)`
- **WHEN** the alert fires
- **THEN** the run is `error` with class `not_numeric`, and no date appears in the run, the audit entry, the log or any message

### Requirement: The condition

An alert SHALL have `condition: { operator, threshold }` with `operator` one of `gt`, `gte`, `lt`, `lte`, `eq`, `neq` and `threshold` a finite JSON number (not a string, not `NaN`). The condition is met when `value <operator> threshold` holds for the number read. An alert SHALL also have `forChecks` (an integer 1 to 10, default 1), `cooldownMinutes` (an integer 0 to 10080, default 60), `renotifyMinutes` (0, default, or an integer from 60 to 10080 and not below `cooldownMinutes`) and `onNoData` (`"error"`, the default, or `"ignore"`).

#### Scenario: Operators

- **GIVEN** the value 100
- **WHEN** the conditions `gt 100`, `gte 100`, `lt 100`, `lte 100`, `eq 100`, `neq 100` are evaluated
- **THEN** they are met: no, yes, no, yes, yes, no

#### Scenario: Bad bodies

- **WHEN** `threshold` is `"100"`, `forChecks` is 0 or 11, `renotifyMinutes` is 30, or `renotifyMinutes` is 60 with `cooldownMinutes` 120
- **THEN** each is `400` `invalid_request` with the path of the field

### Requirement: No data is not a value

A run that returns zero rows, a null measure or a non-finite number SHALL be recorded as status `no_data`. It SHALL NOT satisfy the condition, SHALL NOT clear a triggered alert and SHALL NOT count as a check for `forChecks`. With `onNoData` `"error"` it SHALL count as a failed fire (the class `no_data`), so three in a row put the alert in `error`; with `"ignore"` the state and the counters stay as they are and no notification is sent.

#### Scenario: Ignored

- **GIVEN** an alert in `triggered` with `onNoData: "ignore"`
- **WHEN** a check returns no rows
- **THEN** the run is `no_data`, the state stays `triggered`, nothing is sent

#### Scenario: Three in a row

- **GIVEN** an alert in `ok` with `onNoData: "error"`
- **WHEN** three checks in a row return no rows
- **THEN** the third puts it in `error` (class `no_data`) and one `alert.error` notice is queued

### Requirement: States and the transitions that notify

An alert SHALL be in one of `ok`, `triggered`, `error`; a new alert is `ok`. After a successful check: in `ok`, a met condition SHALL raise a counter and the state becomes `triggered` when the counter reaches `forChecks`; an unmet one SHALL clear the counter; in `triggered` the unmet condition SHALL raise the counter and the state becomes `ok` at `forChecks`; a met one clears it; in `error` the first successful check makes the state `ok` and the check counts as the first of `ok`. Three failed fires in a row SHALL make the state `error`. These transitions SHALL queue a notice: `ok` or `error` to `triggered` (`alert.triggered`), `triggered` or `error` to `ok` (`alert.recovered`), and entering `error` (`alert.error`, once; not repeated while in `error`). When one check both leaves `error` and triggers, only `alert.triggered` SHALL be queued. `alert.triggered` SHALL be suppressed (the state still changes, the run records `suppressed: "cooldown"`) when the previous `alert.triggered` notice was queued less than `cooldownMinutes` ago; `alert.recovered` SHALL be queued only if the matching `alert.triggered` notice was queued (or the alert came from `error`). While the state stays `triggered`, with `renotifyMinutes` above 0, `alert.still_triggered` SHALL be queued whenever that long has passed since the last notice. Changing `dashboardId`, `widgetId`, `condition` or the measure or point SHALL set the state to `ok`, clear the counters and queue nothing, and the `job` audit entry SHALL say the state was reset; changing the name, channels, schedule or `enabled` SHALL NOT change the state.

#### Scenario: For two checks

- **GIVEN** `forChecks` 2 and a condition `gt 100` in `ok`, and the values 150, 90, 150, 160
- **WHEN** four checks run
- **THEN** the state is `ok` after the first three (the counter cleared by the 90) and `triggered` after the fourth, with one `alert.triggered` notice

#### Scenario: Recovery

- **GIVEN** a `triggered` alert whose trigger notice was sent
- **WHEN** a check finds the condition unmet
- **THEN** the state is `ok` and one `alert.recovered` notice is queued

#### Scenario: Flapping

- **GIVEN** `cooldownMinutes` 60, `forChecks` 1, and a value that crosses the threshold up, down, up within 20 minutes
- **WHEN** the three checks run
- **THEN** one `alert.triggered` notice is queued (the second trigger is suppressed), the recovery in between is queued because its trigger was, and the run of the suppressed trigger says `cooldown`

#### Scenario: Suppressed trigger, no recovery

- **GIVEN** a `triggered` alert whose notice was suppressed by the cooldown
- **WHEN** the condition clears
- **THEN** the state is `ok` and no `alert.recovered` notice is queued

#### Scenario: Error and back

- **GIVEN** an `ok` alert and three failed fires
- **WHEN** the third fails, and later one fire succeeds with the condition unmet
- **THEN** one `alert.error` notice is queued at the third and one `alert.recovered` after the success; a fourth failed fire in between queued nothing

#### Scenario: A reminder

- **GIVEN** `renotifyMinutes` 120 and an alert triggered for 5 hours
- **WHEN** the checks run
- **THEN** `alert.still_triggered` is queued about every 120 minutes and not at every check

#### Scenario: A change that resets

- **WHEN** the threshold of a `triggered` alert is changed through `PATCH`
- **THEN** the state is `ok`, no notice is queued, and the `job` audit entry text names the reset

### Requirement: Run now and the stored last value

`POST /api/v1/alerts/{id}/run` SHALL evaluate the alert once, as a check would, and answer the number read, whether the condition is met and the class of a failure, and SHALL NOT change the state or the counters and SHALL NOT queue or send anything; it SHALL write a run record with `trigger` `manual` that does not count as a check. The job SHALL keep the last number read by a scheduled check (`lastValue`, `lastCheckedAt`) for the list.

#### Scenario: Dry run

- **GIVEN** an `ok` alert whose condition is met now
- **WHEN** `POST /alerts/{id}/run` is called
- **THEN** the answer says the condition is met with the value, the alert is still `ok`, the counter is unchanged and no delivery exists

### Requirement: A reset keeps the notice timestamps

The reset of an alert's state (a change of widget, measure, point or condition) SHALL set the state to `ok` and clear the streak, the failure count and the flag that a `triggered` notice was sent, and SHALL NOT clear `last_trigger_at` or `last_notice_at`, so a reset cannot be used to have a `triggered` notice sent inside the cooldown or a reminder sent early.

#### Scenario: A reset does not dodge the cooldown

- **GIVEN** an alert with `cooldownMinutes` 60 that sent `alert.triggered` 10 minutes ago
- **WHEN** an editor changes its threshold (a reset) and the next check breaches
- **THEN** the state becomes `triggered`, and no `alert.triggered` notice is sent until the 60 minutes have passed
