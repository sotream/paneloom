# alerts-screens Specification

## Purpose
TBD - created by archiving change alerts-ui. Update Purpose after archive.

## Requirements

### Requirement: Who sees alerts and reports

The Alerts section, the AlertBell, the inspector's Alerts tab and the report dialog SHALL be shown to `editor` and `admin` only. A `viewer` SHALL make no call to `/alerts`, `/reports` or `/webhooks`, and `#/alerts` and `#/alerts/reports` SHALL show the not-found page for them. Jobs on a dashboard the caller cannot see at `edit` are not in the lists (the API leaves them out), and the UI SHALL NOT try to show them.

#### Scenario: A viewer

- **WHEN** a `viewer` opens a dashboard with alerts and then `#/alerts`
- **THEN** no bell is in any widget header, the inspector has no Alerts tab, the network log has no call to `/alerts`, and `#/alerts` shows the not-found page

### Requirement: The AlertBell in the widget header

For an editor or admin, a `KpiCard` or `LineChart` widget that has at least one alert SHALL show the AlertBell. Its state SHALL be the worst state among the widget's enabled alerts (`error` over `triggered` over `ok`), and `ok` when all its alerts are paused. Its label SHALL be "Alerts: <n> triggered" when any is triggered, otherwise "Alerts: <n> can't be checked" when any is in error, otherwise "Alerts: all OK". Activating it SHALL open the inspector on the Alerts tab. It SHALL be pressed while that tab is open for that widget. The states SHALL come from one `GET /alerts?dashboardId=` of the dashboard (following `next`), read when the dashboard opens and again after any alert change.

#### Scenario: Worst state

- **GIVEN** a KPI card with one `ok` alert and one `triggered` alert
- **WHEN** the dashboard opens
- **THEN** the bell is in `data-semantic-threshold`, its accessible name is "Alerts: 1 triggered", and pressing it opens the Alerts tab with the bell pressed

#### Scenario: No alert, no bell

- **WHEN** a widget has no alert, or is a bar chart or a table
- **THEN** its header has no bell

### Requirement: The Alerts tab

The Alerts tab holds the AlertsPanel. It SHALL work as follows.

- **List** (`view=list`): the heading "Alerts", the button "New alert" (secondary `s`, plus icon), the line "Checked on the server every few minutes, without dashboard filters.", and one `AlertItem` per alert of the widget, sorted triggered, error, ok, paused, then by name.
- **Empty** (`view=empty`): the heading "Alerts", the sentence "Get an email or a webhook when this number crosses a threshold. The server checks it every few minutes, without dashboard filters.", and "New alert".
- **The form.** It has "‹ Alerts" (back to the list) above its title. A new alert's title is "New alert"; an existing alert's title is its `JobState` and its name. The fields, in order:
  - Name, suggested from the widget and the condition and editable.
  - For a line chart, Value (a Select of the chart's measures by label, sent as `measure`) and Point: a SegmentedControl "Last point" | "Previous point" with the hint "The last point can still be filling up. The previous point is the last complete one.", sent as `point`.
  - "When <measure label>", or "When <measure label> (previous point)" when the point is previous, with an operator Select ("is above", "is at or above", "is below", "is at or below", "equals", "doesn't equal", sent as `gt`, `gte`, `lt`, `lte`, `eq`, `neq`) and a 112 px threshold TextField. The threshold is a number in the widget's unit; for a percent widget a typed `3` SHALL be sent as `0.03`.
  - Under the condition of a new alert, the hint "Now <value> on the card. The server reads the widget without dashboard filters, so its number can differ." Under the condition of an existing alert, the hint "Changing the value, point or condition resets the state to OK."
  - Check every: the options "5 minutes", "15 minutes", "30 minutes", "1 hour", "6 hours", "1 day" (sent as `everyMinutes` 5, 15, 30, 60, 360, 1440), without the options below `jobs.minPeriodMinutes`. A stored value that is not an option is shown as one more option, "<n> minutes".
  - Email: a RecipientsField with the hint "Up to 10 addresses.". When `jobs.email.available` is false, the field is replaced by a `Notice` info "Email isn't set up on this server. An admin can turn it on."
  - Webhooks: a checkbox per destination, with its name and its host (and its port when it is not 443), at most 3 checked. The section is absent when there are no destinations or `jobs.webhooks.available` is false.
  - Advanced: a Disclosure, collapsed on a new alert, whose summary names the current values ("1 check · quiet for 1 h · no data is an error"). It holds these fields:
    - Trigger after: "1 check in a row" … "10 checks in a row", with the hint "One odd reading won't notify anyone.". Sent as `forChecks`.
    - Quiet time after a notice: "Off", "15 minutes", "1 hour", "6 hours", "1 day", "1 week", default "1 hour", with the hint "A new trigger within this time changes the state but sends nothing.". Sent as `cooldownMinutes` 0, 15, 60, 360, 1440, 10080.
    - Remind while triggered: "Off", "Every hour", "Every 6 hours", "Every day". Options shorter than the quiet time are disabled. Sent as `renotifyMinutes` 0, 60, 360, 1440.
    - When there is no data: a SegmentedControl "Count as error" | "Ignore", with the hint "Three empty checks in a row put the alert in Error.". Sent as `onNoData` `error` or `ignore`.
  - The footer of a new alert is "Cancel" and "Create alert". The footer of an existing alert is "Run now" (ghost, play), "Send test" (ghost, send), "Cancel" and "Save".
- **Run now and Send test** are absent on a new alert: the server runs saved alerts only. Opening a form, new or existing, SHALL send no `…/run` and no `…/test`; only the buttons do.
- **The Run now result** SHALL be a `Notice` info titled "Run now" above the footer, with "<measure> is <formatted>. The condition is met. Nothing was sent: this was a dry run." when the condition is met. The texts for not met, no data and error wait for the designer.
- **Save** sends only the changed keys in `PATCH`. Create sends `POST /alerts` with the widget's `dashboardId` and `widgetId`; `measure` and `point` go only for a line chart.
- **Errors** SHALL be shown under the field that the issue's `path` names (an Advanced field opens the Disclosure). The other refusals SHALL be shown as a `Notice` above the footer.
- **The threshold preview.** While the form is open for a line chart, the chart SHALL show the threshold as its `ChartThreshold`, labelled "Alert: <operator in words> <threshold>" ("Alert: above 24"). The threshold goes when the tab closes or the form closes.
- **The ⋯ of an item** holds "Run now", "Send test", "Pause" or "Resume" (`PATCH { enabled }`), and "Delete alert".

#### Scenario: Create a KPI alert

- **GIVEN** SMTP is configured, the KPI card "Orders today" shows 1,240, and there is no destination
- **WHEN** an editor opens the Alerts tab, presses "New alert", picks "is below", types 100, keeps "15 minutes", adds "ops@example.test" and presses "Create alert"
- **THEN** `POST /alerts` is sent with `condition { operator: "lt", threshold: 100 }`, `schedule { everyMinutes: 15 }`, no `measure` and no `point`, the form has no Webhooks section and no Run now, and the list shows the new item with "OK"

#### Scenario: A line chart alert

- **WHEN** the form is opened for the line chart "New leads per week" and "Previous point" is chosen with "is above" 24
- **THEN** the condition label reads "When Leads (previous point)", the chart shows the threshold "Alert: above 24", and the body sends `point: "previous"` and the chart's measure alias

#### Scenario: Percent

- **WHEN** the threshold 3 is typed for a percent KPI and the alert is created
- **THEN** the body has `threshold: 0.03`, and the item reads "Above 3% · …"

#### Scenario: A server error under its field

- **WHEN** `POST /alerts` answers `400` with an issue at `/renotifyMinutes`
- **THEN** Advanced opens and the message is under "Remind while triggered"

#### Scenario: Email is off

- **GIVEN** `jobs.email.available` is false
- **WHEN** the form opens
- **THEN** the Email field is the Notice "Email isn't set up on this server. An admin can turn it on."

#### Scenario: Remind shorter than quiet

- **WHEN** Quiet time is "1 day"
- **THEN** "Every hour" and "Every 6 hours" are disabled under Remind while triggered

### Requirement: The Alerts page

`#/alerts` SHALL show the page title "Alerts", the tabs "Alerts" and "Reports", and, on the Alerts tab, a table of `AlertRow`s of every alert the caller can see (all pages of `GET /alerts`), sorted triggered, error, ok, paused, then by name. A row SHALL show the following columns.

- **State**: the `JobState`; "Paused" when disabled.
- **Alert**: the name, and "<dashboardTitle> · <widget title>".
- **Condition**: the measure, the operator as a sign (`>`, `≥`, `<`, `≤`, `=`, `≠`) and the threshold formatted like the widget, with "(previous point)" after the measure when the point is previous ("Revenue (previous point) < 5,000").
- **Last value**:
  - ok or triggered: the last value formatted like the widget, with "checked <relative time>" below; a triggered alert has "since <time of stateSince>" below instead.
  - error: "Couldn't check" and "<class in words> (<failedChecks>×)".
  - paused: "—", and the text of its `disabledReason` below. With the State column's "Paused", that is the whole paused row: no pauser and no date.
- **Checks**: "Every 15 min", "Every 1 h", "Every 1 day", or "Every <n> min".
- **Sends to**, and **⋯** with Run now, Send test, Pause or Resume, and Delete alert.

The whole row SHALL be a link to `#/dashboards/<dashboardId>/alerts/<widgetId>/<alertId>`. There SHALL be no "New alert" on this page. With no alert, the Alerts tab SHALL show `EmptyState` `page=alerts`, whose "Open dashboards" goes to `#/dashboards`.

#### Scenario: The rows of the mockup

- **GIVEN** alerts in the states triggered, error (3 failed checks, `source_unreachable`), ok and paused
- **WHEN** an editor opens `#/alerts`
- **THEN** the rows are in that order, the error row reads "Couldn't check" over "Source unreachable (3×)", and the paused row's text is `text-muted` with "—" as Last value

#### Scenario: A row opens the widget

- **WHEN** the "Refund rate high" row is activated
- **THEN** the address is `#/dashboards/<Shop sales id>/alerts/<Refund rate id>/<alert id>`, and the dashboard "Shop sales" opens with the widget "Refund rate" selected and the inspector on its Alerts tab, the form of that alert open

### Requirement: The Reports page

`#/alerts/reports` SHALL show the same title and tabs, a page action "New report" (secondary, plus icon), and a table of `ReportRow`s (all pages of `GET /reports`), sorted error, ok, paused, then by name. A row SHALL show the following columns.

- **State.**
- **Report**: the name, and "<dashboardTitle> · <cards> cards".
- **Schedule**, in words: "Every day at 07:00", "Mondays at 08:30", "Mon–Fri at 08:30" for the five weekdays, "On the 1st at 09:00", "Last day of the month at 18:00". The time zone is below in `label` / `text-subtle`.
- **Last sent**, from `lastRun`:
  - `ok` or `partial`: the date and time, and "<ok + noData> of <ok + noData + unavailable> cards", all from `lastRun.cards`, the counts of that run. The report's current `cards` is not used here: the cards of the dashboard may have changed since.
  - `skipped` with `skipReason` `missed`: "Skipped: the service was down".
  - `error`: "Failed <date and time>" and "No card could be read".
  - no run yet: "—".
- **Next**: `nextRunAt` in the report's time zone; "—" when paused.
- **Sends to**, and **⋯** with "Preview email", "Send test", "Pause" or "Resume", and "Delete report".

A row SHALL open the report dialog for editing. With no report, the tab SHALL show the heading "No reports yet" and "New report"; its body line waits for the designer.

#### Scenario: Partial and failed

- **GIVEN** a report whose last scheduled run was `partial` with 11 of 12 cards read, and one whose last run was `error`
- **WHEN** the Reports tab is shown
- **THEN** the first reads "11 of 12 cards" and the second "Failed …" over "No card could be read", in the Error row first

#### Scenario: The total is the run's own

- **GIVEN** a report whose last run read 3 of 3 cards, after which a fourth KPI card was added to the dashboard (`cards` is now 4)
- **WHEN** the Reports tab is shown
- **THEN** Last sent reads "3 of 3 cards" and the Report column reads "<dashboard> · 4 cards"

#### Scenario: A missed slot

- **GIVEN** the last scheduled run of a report is `skipped` with `skipReason` `missed`
- **WHEN** the Reports tab is shown
- **THEN** its Last sent reads "Skipped: the service was down"

### Requirement: The report dialog

The report dialog (`Dialog` `type=report`) SHALL be titled "Email report" for a new report and "Edit report" for an existing one. It SHALL have these fields, in order:

- **Name.**
- **Dashboard**: a Select of the dashboards the caller can edit. It is fixed for an existing report, since `dashboardId` cannot change.
- **Cards**: a SegmentedControl "All KPI cards" | "Choose cards". "All KPI cards" sends `widgetIds: null` and sends every card, including ones added later, in layout order. "Choose cards" shows a checkbox per KPI card in layout order, at most 12 checked. The hint is "Up to 12 cards. Charts and tables can't be in a report yet."
- **Repeat**: a SegmentedControl "Daily" | "Weekly" | "Monthly". Weekly shows "Days" (the DayPicker, sent as ISO `weekdays`, 1 is Monday). Monthly shows "Day of month" (a Select of "1st" … "28th" and "Last day", sent as `dayOfMonth` 1 to 28 or `"last"`).
- **Time** (a 112 px TextField, 24-hour `HH:MM`) and **Time zone** (a Select of the IANA zones of the browser, the viewer's zone first), sent as `schedule.time` and `timezone`.
- **Email**: the RecipientsField, or the email Notice of the Alerts tab when email is off.
- **Webhooks**: a checkbox per destination; absent when there is none.
- **Preview** (existing reports only): the `subject` and `text` of `POST /reports/{id}/run` as plain text, "Subject: <subject>", an empty line and the text, in `code` on `surface-sunken`, with the hint "What the next email will say, read now. Nothing was sent." The preview SHALL be read when "Preview email" is pressed, not when the dialog opens.

The footer of a new report SHALL be "Cancel" and "Create report". The footer of an existing report SHALL be "Preview email" (ghost, play), "Send test" (ghost, send), "Cancel" and "Save". Preview email and Send test appear only once the report exists. The errors follow the alert form's rule.

#### Scenario: A weekly report

- **WHEN** an editor creates "Monday KPIs" on "Shop sales", Choose cards with "Orders today" and "Revenue", Weekly with Mon–Fri, 08:30, Europe/Kyiv, and one address
- **THEN** `POST /reports` is sent with `widgetIds` of those two cards, `schedule { frequency: "weekly", time: "08:30", weekdays: [1,2,3,4,5] }` and `timezone: "Europe/Kyiv"`, and the row reads "Mon–Fri at 08:30" over "Europe/Kyiv"

#### Scenario: Preview

- **WHEN** "Preview email" is pressed in Edit report
- **THEN** `POST /reports/{id}/run` is sent once, and the Preview shows "Subject: [Paneloom] Report: Monday KPIs" followed by the returned text and the hint

#### Scenario: Opening the dialog runs nothing

- **GIVEN** a saved report on a PostgreSQL source with the source's statement log on
- **WHEN** an editor opens Edit report from its row and closes it without pressing Preview email or Send test, and then opens New report
- **THEN** no `POST /reports/{id}/run` or `…/test` was sent, the source's statement log has no new statement, the budget counter is unchanged, and the report's runs list has no new `manual` run

#### Scenario: New report has no preview

- **WHEN** the dialog is opened from "New report"
- **THEN** its title is "Email report", its footer is Cancel and Create report, and there is no Preview, Preview email or Send test

### Requirement: Rate limits and lost access in the job actions

A `429` `rate_limited` from Run now, Send test or Preview email SHALL be shown as a `Notice` warning that says when to try again, from `retry-after`. A `409` `access_lost` from Send test SHALL be shown as a `Notice` error. The per-channel `results` of a test SHALL be shown; how they are drawn waits for the designer. A `422` `channel_unavailable` and the `warnings` `channel_unavailable` of a stored job SHALL say which channel is off.

#### Scenario: Too many runs

- **GIVEN** `RATE_LIMIT_JOB_ACTIONS=1`
- **WHEN** Run now is pressed twice within the window
- **THEN** the second shows the warning Notice and the form keeps its values
