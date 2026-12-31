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
  - Webhooks: a checkbox per destination, with its name and its host (and its port when it is not 443), at most 3 checked. When `jobs.webhooks.available` is false, the checkboxes are replaced by the `Notice` info "Webhooks are off on this server. To turn them on, set WEBHOOK_ALLOWED_HOSTS." for an `admin` and "Webhooks are off on this server. Ask an admin to turn them on." for an `editor`. When webhooks are available and there is no destination, the section is absent.
  - Advanced: a Disclosure, collapsed on a new alert, whose summary names the current values ("1 check · quiet for 1 h · no data is an error"). It holds these fields:
    - Trigger after: "1 check in a row" … "10 checks in a row", with the hint "One odd reading won't notify anyone.". Sent as `forChecks`.
    - Quiet time after a notice: "Off", "15 minutes", "1 hour", "6 hours", "1 day", "1 week", default "1 hour", with the hint "A new trigger within this time changes the state but sends nothing.". Sent as `cooldownMinutes` 0, 15, 60, 360, 1440, 10080.
    - Remind while triggered: "Off", "Every hour", "Every 6 hours", "Every day". Options shorter than the quiet time are disabled. Sent as `renotifyMinutes` 0, 60, 360, 1440.
    - When there is no data: a SegmentedControl "Count as error" | "Ignore", with the hint "Three empty checks in a row put the alert in Error.". Sent as `onNoData` `error` or `ignore`.
  - The footer of a new alert is "Cancel" and "Create alert". The footer of an existing alert is "Run now" (ghost, play), "Send test" (ghost, send), "Cancel" and "Save".
- **Why it is paused or failing.** Above the form of an existing alert:
  - a paused alert whose `disabledReason` is not `manual` SHALL show a `Notice` warning with the form text of its reason for the caller's role ("The words of the job screens");
  - an alert in `error` SHALL show a `Notice` error with the form sentence of its `lastErrorClass`.
  - A `manual` pause shows nothing more.
- **Run now and Send test** are absent on a new alert: the server runs saved alerts only. Opening a form, new or existing, SHALL send no `…/run` and no `…/test`; only the buttons do.
- **The Run now result** SHALL be a `Notice` titled "Run now" under the condition, with the tone and the text of the Run now table of "The words of the job screens" for the answer (met, not met, no data with each `onNoData`, error).
- **The Send test result** SHALL be one `Notice` above the footer, as "The words of the job screens" says.
- **Save** sends only the changed keys in `PATCH`. Create sends `POST /alerts` with the widget's `dashboardId` and `widgetId`; `measure` and `point` go only for a line chart.
- **Errors** SHALL be shown under the field that the issue's `path` names (an Advanced field opens the Disclosure). The other refusals SHALL be shown as a `Notice` above the footer, with the texts of "The words of the job screens" where it has one.
- **The threshold preview.** While the form is open for a line chart, the chart SHALL show the threshold as its `ChartThreshold`, labelled "Alert: <operator in words> <threshold>" ("Alert: above 24"). The threshold goes when the tab closes or the form closes.
- **The ⋯ of an item** holds "Run now", "Send test", "Pause" or "Resume" (`PATCH { enabled }`), and "Delete alert". Resume follows "Who may resume a paused job". Run now and Send test from the ⋯ show their result as the Notice of the form would, above the list. "Delete alert" asks first ("Deleting an alert or a report").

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

#### Scenario: Webhooks are off

- **GIVEN** `jobs.webhooks.available` is false
- **WHEN** an editor opens the form, and then an admin opens it
- **THEN** the editor's Webhooks section is the Notice info "Webhooks are off on this server. Ask an admin to turn them on." and the admin's is "Webhooks are off on this server. To turn them on, set WEBHOOK_ALLOWED_HOSTS.", with no checkbox

#### Scenario: Remind shorter than quiet

- **WHEN** Quiet time is "1 day"
- **THEN** "Every hour" and "Every 6 hours" are disabled under Remind while triggered

#### Scenario: Run now, not met

- **GIVEN** a saved alert on the KPI card whose measure label is "Revenue", "is below" 5,000, and the widget reads 5,120
- **WHEN** Run now is pressed
- **THEN** one `POST …/run` is sent and the Notice info under the condition reads "Revenue is 5,120. The condition isn't met. Nothing was sent: this was a dry run."

#### Scenario: Run now, error

- **WHEN** Run now answers `status: "error"` with `errorClass: "query_timeout"`
- **THEN** the Notice error reads "Couldn't read Revenue: query timed out. Nothing was sent."

#### Scenario: A failing alert says why

- **GIVEN** an alert in `error` with `lastErrorClass` `budget_exceeded`
- **WHEN** its form opens
- **THEN** a Notice error above the form reads "This source has used up its query budget for now. Checks continue when it resets."

### Requirement: The Alerts page

`#/alerts` SHALL show the Monitoring page of `app-navigation` "List page layout" (no visible title, the visually hidden `h1` "Monitoring", the tabs "Alerts" and "Reports" in the tab bar with no action, and on the Alerts tab a toolbar row with the count only, "5 alerts · 1 triggered · 1 failing", `app-navigation` "The toolbar row of a list page") and, on the Alerts tab, a table of `AlertRow`s of every alert the caller can see (all pages of `GET /alerts`), sorted triggered, error, ok, paused, then by name. A row SHALL show the following columns.

- **State**: the `JobState`; "Paused" when disabled.
- **Alert**: the name, and "<dashboardTitle> · <widget title>".
- **Condition**: the measure, the operator as a sign (`>`, `≥`, `<`, `≤`, `=`, `≠`) and the threshold formatted like the widget, with "(previous point)" after the measure when the point is previous ("Revenue (previous point) < 5,000").
- **Last value**:
  - ok or triggered: the last value formatted like the widget, with "checked <relative time>" below; a triggered alert has "since <time of stateSince>" below instead. A triggered alert whose `heldByQuietTime` is true (`jobs-api` "The alert view says when the quiet time held a trigger back") has "Not sent: quiet time" below instead, in `text-muted` (the cell's second line marked `muted`, `alert-components` "The list rows").
  - error: "Couldn't check" and the short text of its `lastErrorClass` ("The words of the job screens"), followed by " (<failedChecks>×)" when `failedChecks` is above 1.
  - paused: "—", and below it, in `text-muted`, the row text of its `disabledReason`; a `manual` pause has nothing below the "—". With the State column's "Paused", that is the whole paused row: no pauser and no date.
- **Checks**, from `schedule.everyMinutes` (`checksText` in `job-texts.ts`): "Every hour" for 60; "Every <n> hours" for another whole number of hours below a day ("Every 6 hours"); "Every day" for 1440; "Every <n> min" for anything else ("Every 5 min", "Every 15 min", "Every 90 min"). The form's presets and the `AlertItem` rule line ("every 15 min") are not changed.
- **Sends to**, and **⋯** with Run now, Send test, Pause or Resume, and Delete alert. Resume follows "Who may resume a paused job"; Delete alert asks first ("Deleting an alert or a report"); the results of Run now and Send test follow "The result of a row's action".

The whole row SHALL be a link to `#/dashboards/<dashboardId>/alerts/<widgetId>/<alertId>`. There SHALL be no "New alert" on this page. The Alerts tab SHALL show, when it has no row, with or without reports, `EmptyState` `page=alerts` (`alert-components` "EmptyState for alerts"), whose "Open dashboards" goes to `#/dashboards`.

#### Scenario: The rows of the mockup

- **GIVEN** alerts in the states triggered, error (3 failed checks, `source_unreachable`), ok and paused (`manual`)
- **WHEN** an editor opens `#/alerts`
- **THEN** the rows are in that order, the error row reads "Couldn't check" over "Source unreachable (3×)", and the paused row's text is `text-muted` with "—" as Last value and nothing below it

#### Scenario: A paused row names its reason

- **GIVEN** a paused alert with `disabledReason` `access_lost`, and one with `invalid_schedule`
- **WHEN** the Alerts tab is shown
- **THEN** their Last value reads "—" over "Creator lost access" and "—" over "Schedule can't be read"

#### Scenario: A row opens the widget

- **WHEN** the "Refund rate high" row is activated
- **THEN** the address is `#/dashboards/<Shop sales id>/alerts/<Refund rate id>/<alert id>`, and the dashboard "Shop sales" opens with the widget "Refund rate" selected and the inspector on its Alerts tab, the form of that alert open

#### Scenario: Reports but no alerts

- **GIVEN** the caller sees one report and no alert
- **WHEN** `#/alerts` opens
- **THEN** the tab shows `paneloom-05`, the heading "No alerts yet", "Alerts work on KPI cards and line charts. Open a dashboard, select one, and add an alert in its Alerts tab." and the secondary button "Open dashboards", which goes to `#/dashboards`

#### Scenario: A trigger held back by the quiet time

- **GIVEN** a triggered alert "Refund rate high" whose `lastValue` is 0.042 on a percent widget and whose `heldByQuietTime` is true
- **WHEN** the Alerts tab is shown
- **THEN** its Last value reads "4.2%" over "Not sent: quiet time" in `text-muted`, and there is no "since" line

#### Scenario: A trigger that was sent

- **GIVEN** a triggered alert whose `heldByQuietTime` is false and whose `stateSince` is today at 09:12
- **WHEN** the Alerts tab is shown
- **THEN** its Last value has "since 09:12" below the value, in `text-subtle`

#### Scenario: Checks in words

- **WHEN** alerts with `everyMinutes` 5, 15, 60, 360 and 1440 are listed
- **THEN** their Checks read "Every 5 min", "Every 15 min", "Every hour", "Every 6 hours" and "Every day"

### Requirement: The Reports page

`#/alerts/reports` SHALL show the same page and tabs and, while the caller sees at least one report, a toolbar row `space-7` under the tab bar with "New report" (a secondary `m` button with the `plus` icon) first on the inset line and the count "3 reports" after it (`app-navigation` "The toolbar row of a list page"), the tab bar holding the tabs only, and a table of `ReportRow`s `space-3` under the toolbar row (all pages of `GET /reports`), sorted error, ok, paused, then by name. A row SHALL show the following columns.

- **State.**
- **Report**: the name, and "<dashboardTitle> · <cards> cards".
- **Schedule**, in words: "Every day at 07:00", "Mondays at 08:30", "Mon–Fri at 08:30" for the five weekdays, "On the 1st at 09:00", "Last day of the month at 18:00". The time zone is below in `label` / `text-subtle`.
- **Last sent**, from `lastRun`:
  - `ok` or `partial`: the date and time, and "<ok + noData> of <ok + noData + unavailable> cards", all from `lastRun.cards`, the counts of that run. The report's current `cards` is not used here: the cards of the dashboard may have changed since.
  - `skipped` with `skipReason` `missed`: "Skipped: the service was down".
  - `error`: "Failed <date and time>" and "No card could be read".
  - no run yet: "—".
- **Next**: `nextRunAt` in the report's time zone. When paused: "—", and below it, in `text-muted`, the row text of its `disabledReason` ("The words of the job screens"), as the Last value of an alert row; a `manual` pause has nothing below the "—".
- **Sends to**, and **⋯** with "Preview email", "Send test", "Pause" or "Resume", and "Delete report". "Preview email" opens the report dialog of that report and reads its preview, as pressing Preview email there does. Resume follows "Who may resume a paused job"; Delete report asks first ("Deleting an alert or a report"); the result of Send test follows "The result of a row's action".

A row SHALL open the report dialog for editing. With no report, the tab SHALL show an `EmptyState` with the heading "No reports yet", the body "A report emails a dashboard's KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report." and the button "New report", which opens the report dialog as the toolbar row's button does; the toolbar row is then not drawn, so "New report" is on the page once.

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

#### Scenario: No report yet

- **GIVEN** the caller sees no report
- **WHEN** the Reports tab is shown
- **THEN** it shows "No reports yet", "A report emails a dashboard's KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report." and the button "New report", and no other "New report" is on the page

#### Scenario: A paused report names its reason

- **GIVEN** a paused report with `disabledReason` `creator_token_revoked`, and one with `manual`
- **WHEN** the Reports tab is shown
- **THEN** the first's Next reads "—" over "Creator's token revoked" in `text-muted`, and the second's Next reads "—" with nothing below it

### Requirement: The report dialog

The report dialog (`Dialog` `type=report`) SHALL be titled "Email report" for a new report and "Edit report" for an existing one. It opens from "New report" and a row of the Reports page, and from "Email report…" of the dashboard menu (`app-navigation` "Dashboard page header"). Opened from the dashboard menu, it is the new-report dialog with that dashboard chosen, and that dashboard cannot be changed (a report belongs to one dashboard). In a new report, from either entry, Name SHALL start empty with the hint "e.g. Weekly sales summary" (a placeholder: shown while the field is empty, also while it is focused, and gone once the person types), Cards SHALL start at "All KPI cards" with no card list shown, and "Create report" SHALL be disabled while Name is empty or only spaces. It SHALL have these fields, in order:

- **Name.**
- **Dashboard**: from "New report", a searchable select (`SearchableSelect` of `form-components`, the `SelectMenu` of the source picker in Ask AI; not the native select) of "The Dashboard select". From the dashboard menu, and for an existing report (`dashboardId` cannot change), it SHALL be the read-only select of `form-components` ("The read-only select") showing the dashboard's title.
- **Cards**: a SegmentedControl "All KPI cards" | "Choose cards". "All KPI cards" sends `widgetIds: null` and sends every card, including ones added later, in layout order. "Choose cards" shows a checkbox per `KpiCard` of the dashboard, and only those, in layout order, at most 12 checked. A dashboard with no `KpiCard` shows "The cards of a dashboard with no KPI card" in place of the cards. The hint is "Up to 12 cards. Charts and tables can't be in a report yet."
- **Repeat**: a SegmentedControl "Daily" | "Weekly" | "Monthly". Weekly shows "Days" (the DayPicker, sent as ISO `weekdays`, 1 is Monday). Monthly shows "Day of month" (a Select of "1st" … "28th" and "Last day", sent as `dayOfMonth` 1 to 28 or `"last"`).
- **Time** (a 112 px TextField, 24-hour `HH:MM`) and **Time zone** (the searchable select of `form-components`, "The searchable select", with the rows of "Time zone rows" to "Stored and saved time zones"), sent as `schedule.time` and `timezone`.
- **Email**: the RecipientsField, or the email Notice of the Alerts tab when email is off.
- **Webhooks**: a checkbox per destination; absent when there is none.

When email is off and there is no webhook, Email and Webhooks are replaced by one `Notice` at the top of the dialog ("When nothing can send the report").
- **Preview** (existing reports only): the `subject` and `text` of `POST /reports/{id}/run` as plain text, "Subject: <subject>", an empty line and the text, in `code` on `surface-sunken`, with the hint "What the next email will say, read now. Nothing was sent." The preview SHALL be read when "Preview email" is pressed, not when the dialog opens.

Above the fields of an existing report, below the "can't be sent" Notice of "When nothing can send the report" when that is shown, a paused report whose `disabledReason` is not `manual` SHALL show the `Notice` warning of its reason for the caller's role, and a report in `error` the `Notice` error of its `lastErrorClass` ("The words of the job screens"). A report in the `no_widgets` error SHALL show only that error Notice and not the line of "The cards of a dashboard with no KPI card".

The footer of a new report SHALL be "Cancel" and "Create report". The footer of an existing report SHALL be "Preview email" (ghost, play), "Send test" (ghost, send), "Cancel" and "Save". Preview email and Send test appear only once the report exists. The Send test result is the Notice of the alert form, above the footer. The errors follow the alert form's rule, with the addition of "When nothing can send the report" for the footer buttons Create report, Save and Send test, and the error "Add at least one address or one webhook".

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

#### Scenario: From the dashboard menu

- **WHEN** an editor chooses "Email report…" in the ⋯ menu of the dashboard "Shop sales"
- **THEN** the dialog "Email report" opens with Dashboard read-only showing "Shop sales" (no chevron, no list to open), Name empty with the hint "e.g. Weekly sales summary", Cards on "All KPI cards" with no checkbox shown, the footer Cancel and a disabled "Create report", no Preview, Preview email or Send test, and no request to `/reports` is sent

#### Scenario: The hint while focused and typing

- **GIVEN** the dialog opened from the dashboard menu of "Shop sales"
- **WHEN** Name is focused
- **THEN** the hint "e.g. Weekly sales summary" is still shown
- **WHEN** the person types "M"
- **THEN** the hint is gone and "Create report" is enabled

#### Scenario: A name of spaces only

- **GIVEN** the dialog opened from the dashboard menu
- **WHEN** Name holds only spaces and the person presses Enter in Name or clicks "Create report"
- **THEN** "Create report" is disabled and no `POST /reports` is sent

#### Scenario: Creating from the dashboard menu

- **GIVEN** the dialog opened from the dashboard menu of "Shop sales"
- **WHEN** the person types "Weekly sales summary" and presses "Create report"
- **THEN** `POST /reports` is sent once with the `dashboardId` of "Shop sales", `name: "Weekly sales summary"` and `widgetIds: null`

#### Scenario: New report from the Reports page

- **WHEN** the dialog is opened from "New report" of the Reports page
- **THEN** Dashboard is an editable searchable select of the dashboards the caller can edit that have a KPI card (or, with none, the read-only state of "The Dashboard select"), Name is empty with the hint "e.g. Weekly sales summary", Cards is on "All KPI cards", and "Create report" is disabled until a name that is not only spaces is typed

#### Scenario: Edit report shows its dashboard read-only

- **WHEN** the dialog is opened from the row of "Monday KPIs" on "Shop sales" as "Edit report"
- **THEN** Dashboard is read-only showing "Shop sales" (no chevron, no list to open, not `disabled`, in the tab order), and a save sends no `dashboardId`

#### Scenario: Choosing a time zone by search

- **GIVEN** the dialog "Email report" opened by a viewer whose browser reports `Europe/Kyiv`
- **WHEN** the person opens Time zone, types "lisb", presses Enter, fills the rest and presses "Create report"
- **THEN** Time zone showed "Kyiv · UTC+2" before, shows "Lisbon · UTC+0" after Enter, and `POST /reports` is sent with `timezone: "Europe/Lisbon"`

### Requirement: Rate limits and lost access in the job actions

A `429` `rate_limited` from any job action SHALL be shown as a `Notice` warning "Too many actions in a minute. Try again in <n> seconds.", where `<n>` is the `retry-after` value in seconds; when `retry-after` is 5 or less or absent, the text SHALL be "Too many actions in a minute. Try again in a moment." A `409` `access_lost` from Send test SHALL be shown as a `Notice` error with the sentence the code already has. A `409` `jobs_limit` SHALL be shown as a `Notice` error above the footer, "This server has reached its limit of alerts and reports. Delete ones you no longer need." A `422` `channel_unavailable` and the `warnings` `channel_unavailable` of a stored job SHALL say which channel is off. The per-channel `results` of a test SHALL be shown as "The words of the job screens" says.

#### Scenario: Too many runs

- **GIVEN** `RATE_LIMIT_JOB_ACTIONS=1`
- **WHEN** Run now is pressed twice within the window and the second answer has `retry-after: 30`
- **THEN** the second shows the warning Notice "Too many actions in a minute. Try again in 30 seconds." and the form keeps its values

#### Scenario: A short wait

- **WHEN** a job action answers `429` `rate_limited` with `retry-after: 4`
- **THEN** the warning Notice reads "Too many actions in a minute. Try again in a moment."

#### Scenario: The jobs limit

- **WHEN** "Create alert" answers `409` `jobs_limit`
- **THEN** a Notice error above the footer reads "This server has reached its limit of alerts and reports. Delete ones you no longer need." and the form keeps its values

### Requirement: The words of the job screens

The job screens SHALL use these texts exactly, and SHALL never show a server's message. A short label has no full stop; a sentence has one.

**Pause reasons** (`disabledReason`). The row text goes under "—" in Last value of `AlertRow` and on line 3 of `AlertItem`. The form text goes in the `Notice` warning above the alert form or the report dialog, by the caller's role.

| `disabledReason` | Row | Form, editor | Form, admin |
| --- | --- | --- | --- |
| `manual` | (nothing) | (no Notice) | (no Notice) |
| `creator_token_revoked` | Creator's token revoked | Paused because the API token that created it was revoked. Ask an admin to take it over. | Paused because the API token that created it was revoked. Resume it to run it as you. |
| `access_lost` | Creator lost access | Paused because the person who created it can no longer edit this dashboard. It can run again once they have edit access, or an admin takes it over. | Paused because the person who created it can no longer edit this dashboard. Resume it to run it as you. |
| `invalid_schedule` | Schedule can't be read | Paused because its schedule can't be read. Set the schedule again and save. | Paused because its schedule can't be read. Set the schedule again and save. |

**Error classes** (`lastErrorClass`, every `RunClass`). The short text goes in `AlertRow` under "Couldn't check" and in `AlertItem` after "Couldn't check: ", with " (<n>×)" after it when `failedChecks` is above 1. The sentence goes in the `Notice` error above the alert form or the report dialog. A class not in the table SHALL use the texts of `internal`.

| class | Short | Sentence |
| --- | --- | --- |
| `source_unreachable` | Source unreachable | Paneloom couldn't reach the data source. It will try again at the next check. |
| `query_timeout` | Query timed out | The query took too long. If this keeps happening, make the widget's query cheaper. |
| `budget_exceeded` | Source budget used up | This source has used up its query budget for now. Checks continue when it resets. |
| `busy` | Server busy | Paneloom was busy with other queries. It will try again at the next check. |
| `column_hidden` | Uses a hidden column | The widget reads a column an admin has hidden. Change the widget or ask an admin. |
| `query_rejected` | Query refused | The data source refused the query. Open the widget to see it. |
| `query_too_expensive` | Query too expensive | The query would read too much data. Shorten the widget's period or make the query cheaper. |
| `widget_gone` | Widget removed | The widget this alert watched was removed. Delete the alert or add the widget back. |
| `not_alertable` | Widget can't be watched | Alerts work on KPI cards and line charts, and this widget is now another type. |
| `not_reportable` | Not a KPI card | Reports send KPI cards only, and this card is now another type. |
| `measure_gone` | Value removed | The value this alert watched is no longer in the widget. Pick another value and save. |
| `not_numeric` | Not a number | The widget returned something that isn't a number, so it can't be compared with the threshold. |
| `truncated` | Result cut off | The result was cut off, so the value can't be trusted. Narrow the widget to fewer rows. |
| `no_widgets` | No cards to send | This dashboard has no KPI cards left for the report. |
| `no_data` | No data | The widget returned no data. With “When there is no data: Count as error”, that is a failed check. |
| `timeout` | Out of time | The report ran out of time before this card. The next report will try again. |
| `internal` | Something went wrong | Something went wrong in Paneloom. It will try again at the next check. If it keeps happening, tell your admin. |

**Run now of an alert.** `<measure>` is the value's label as in the form, with " (previous point)" when that point is chosen; `<value>` is `formatted`, the widget's format.

| Answer | Tone | Text |
| --- | --- | --- |
| `conditionMet` true | warning | <measure> is <value>. The condition is met. Nothing was sent: this was a dry run. |
| `conditionMet` false | info | <measure> is <value>. The condition isn't met. Nothing was sent: this was a dry run. |
| `no_data`, `onNoData` `error` | warning | <measure> has no data right now. This check would count as an error. Nothing was sent: this was a dry run. |
| `no_data`, `onNoData` `ignore` | info | <measure> has no data right now. This check would be skipped. Nothing was sent: this was a dry run. |
| `error` | error | Couldn't read <measure>: <short text of `errorClass`, first letter in lower case>. Nothing was sent. |

**Send test.** One `Notice`; its tone is that of the worst channel. The channels are listed in the order of the form, the addresses first; the results come in that order (an email result has `target: null` and is matched by order).

- All sent (success): "Test sent to <channels>." with no list, `<channels>` in the words of `alert-components` "Sends to in words" ("Test sent to 2 addresses and 1 webhook.").
- Some sent (warning): "Test sent to <sent> of <total> destinations." and one line per channel, "<target> — <status>", where `<target>` is the address or the destination's name ("anna@shop.example — Sent", "Ops channel — Failed: the receiver answered with an error", "ops@shop.example — Blocked: this server doesn't send to shop.example").
- None sent (error): "Test not sent." and the same lines.

| status · class | Email | Webhook |
| --- | --- | --- |
| `sent` | Sent | Sent |
| `failed` · `timeout` | Failed: the mail server didn't answer in time | Failed: the receiver didn't answer in time |
| `failed` · `network` | Failed: couldn't reach the mail server | Failed: couldn't reach the receiver |
| `failed` · `tls` | Failed: the mail server's certificate wasn't accepted | Failed: the receiver's certificate wasn't accepted |
| `failed` · `auth` | Failed: the mail server refused Paneloom's sign-in. Tell your admin. | — |
| `failed` · `4xx` | Failed: the mail server refused the message | Failed: the receiver refused the request |
| `failed` · `5xx` | Failed: the mail server had an error | Failed: the receiver had an error |
| `failed` · `redirect` | — | Failed: the receiver tried to redirect. Use the final URL. |
| `failed` · `unsafe_text` | Failed: the message has characters that can't be sent | — |
| `failed` · `secret_unreadable` | — | Failed: the signing secret can't be read. Rotate it. |
| `blocked` · `limit` | Not sent: too many messages right now | Not sent: too many requests right now |
| `blocked` · any other | Blocked: this server doesn't send to <domain of the address> | Blocked: <the `webhook_blocked` text of the class, `settings-screen` "The Webhooks tab and its toolbar row"; a class with no text there uses that of `host_not_allowed`> |
| `channel_unavailable` | Not sent: email is off on this server | Not sent: webhooks are off on this server |
| `destination_gone` | — | Not sent: this webhook was deleted |

**Limits.** `409` `jobs_limit`: "This server has reached its limit of alerts and reports. Delete ones you no longer need." `429` `rate_limited`: "Too many actions in a minute. Try again in <n> seconds." or, at 5 seconds or less, "Too many actions in a minute. Try again in a moment."

The frontend SHALL keep these texts in one table, and a test SHALL pin that every `RunClass` and every `disabledReason` has its texts.

#### Scenario: Every class has words

- **WHEN** the frontend's text table is read
- **THEN** each of the 17 classes has its short text and its sentence as above, and each of the four reasons its row text and its two form texts

#### Scenario: Partial test

- **GIVEN** an alert with the addresses anna@shop.example and ops@shop.example and the destination "Ops channel"
- **WHEN** Send test answers `sent`, `blocked` · `blocked` for the second address, and `failed` · `5xx` for the destination
- **THEN** one Notice warning reads "Test sent to 1 of 3 destinations." over "anna@shop.example — Sent", "ops@shop.example — Blocked: this server doesn't send to shop.example" and "Ops channel — Failed: the receiver had an error"

#### Scenario: All sent

- **WHEN** Send test of a job with two addresses and one destination answers `sent` for all three
- **THEN** one Notice success reads "Test sent to 2 addresses and 1 webhook." with no list

#### Scenario: Nothing sent

- **WHEN** every channel of a test answers `channel_unavailable`
- **THEN** one Notice error reads "Test not sent." over one line per channel, "<address> — Not sent: email is off on this server"

### Requirement: Who may resume a paused job

For a paused alert or report whose `disabledReason` is `creator_token_revoked` or `access_lost`, an `editor` SHALL NOT be offered Resume anywhere: not in the ⋯ of an `AlertItem`, an `AlertRow` or a `ReportRow`, and not in the form or the report dialog. An editor's `PATCH` keeps the creator, so the job would pause again. An `admin` SHALL be offered Resume there: an admin's `PATCH { enabled: true }` is a takeover, and the job then runs as the admin. For `manual` and `invalid_schedule`, Resume is offered to both roles as before.

#### Scenario: An editor and a revoked token

- **GIVEN** an alert paused with `disabledReason` `creator_token_revoked`
- **WHEN** an editor opens its ⋯ on the Alerts page and in the inspector, and opens its form
- **THEN** neither ⋯ has Resume, and the form shows the Notice warning "Paused because the API token that created it was revoked. Ask an admin to take it over."

#### Scenario: An admin takes it over

- **GIVEN** the same alert
- **WHEN** an admin opens its ⋯ and chooses Resume
- **THEN** `PATCH /alerts/{id}` is sent with `{ enabled: true }`, and the form of that alert shows, while it is still paused, "Paused because the API token that created it was revoked. Resume it to run it as you."

### Requirement: The result of a row's action

Run now and Send test started from the ⋯ of a row on the Alerts or Reports page, and from the ⋯ of a destination on Settings · Webhooks, SHALL show their result in one `Notice` above the table, not in a toast. Its text SHALL start with the job's (or destination's) name and a colon. For Run now of an alert, the rest is the result text with the value sentence left out and its first letter in lower case ("Orders today below 100: the condition isn't met. Nothing was sent: this was a dry run."). For the other results, the rest is the result text of the form with its first letter in lower case, and the lines of a test follow it. The Notice SHALL have `role=status` for info and success and `role=alert` for warning and error. It SHALL close with its close button, or be replaced by the next result. Focus SHALL stay on the ⋯. Run now of a report is "Preview email", which opens the report dialog on its preview and shows no Notice above the table.

#### Scenario: Run now from a row

- **GIVEN** the alert "Orders today below 100" whose widget reads 1,240
- **WHEN** an editor chooses Run now in its row's ⋯ on `#/alerts`
- **THEN** a Notice info with `role=status` above the table reads "Orders today below 100: the condition isn't met. Nothing was sent: this was a dry run.", no toast is shown, and focus is on that row's ⋯

#### Scenario: The next result replaces it

- **WHEN** Send test is then chosen in another row and fails for every channel
- **THEN** the first Notice is gone and one Notice with `role=alert` above the table starts with that job's name

### Requirement: Deleting an alert or a report

"Delete alert" and "Delete report" SHALL open a `danger` dialog whose focus starts on Cancel:

- an alert: the title "Delete “<name>”?", the body "It stops checking, and its recipients get no more notices. This can’t be undone.", the button "Delete alert";
- a report: the title "Delete “<name>”?", the body "No more emails are sent. The dashboard stays as it is. This can’t be undone.", the button "Delete report".

The sentence "This can’t be undone." is the ending `dialog-notice` "The danger dialog" requires. Only the button sends `DELETE`.

#### Scenario: Delete an alert

- **WHEN** an editor chooses "Delete alert" for "Orders today below 100"
- **THEN** an alert dialog "Delete “Orders today below 100”?" opens with "It stops checking, and its recipients get no more notices. This can’t be undone.", Cancel has focus, and no `DELETE` is sent until "Delete alert" is pressed

### Requirement: Time zone rows

The Time zone field SHALL hold one row per id of `Intl.supportedValuesOf("timeZone")`, each mapped to its current IANA name through `ZONE_RENAMES`, a checked-in table of renamed zones in `packages/frontend/src/time-zones.ts` (`Europe/Kiev` to `Europe/Kyiv`, `Asia/Calcutta` to `Asia/Kolkata` and the other renames a browser still reports), with no zone twice. A `UTC` row is added when the list has none, and a stored zone (renamed) when the list does not hold it. A row's value is its current name.

#### Scenario: Old names become current names

- **WHEN** the Time zone menu is opened in a browser that lists `Europe/Kiev`, `Asia/Calcutta`, `America/Sao_Paulo` and `Europe/Lisbon`, and no `UTC`
- **THEN** the rows are Kyiv, Kolkata, Sao Paulo, Lisbon and UTC with the values `Europe/Kyiv`, `Asia/Kolkata`, `America/Sao_Paulo`, `Europe/Lisbon` and `UTC`, and no row is "Kiev" or "Calcutta"

#### Scenario: A browser with current names

- **WHEN** the same menu is opened in a browser that lists `Europe/Kyiv` and `UTC`
- **THEN** there is one Kyiv row and one UTC row

#### Scenario: The rename table is sound

- **WHEN** the unit test of `time-zones.ts` runs
- **THEN** for every pair of `ZONE_RENAMES` both names are accepted by `Intl.DateTimeFormat` and have the same offset on 15 January and 15 July of the current year

### Requirement: Time zone labels and order

A row's label SHALL be the last segment of its current name with "_" as a space ("Ho Chi Minh"), and "UTC" for `UTC`. Its trailing text is the UTC offset when the dialog opens: "UTC+2", "UTC+5:30", "UTC−3" (minus sign U+2212), "UTC+0" at zero, minutes only when not zero. Rows are ordered by offset, then label, then name. With no query, "Your time zone" holds the browser's zone (renamed) and "All time zones" the rest. The trigger shows "<label> · <offset>". The UTC row keeps its offset like every other row: "UTC" with "UTC+0", and its trigger text is "UTC · UTC+0" (decided by the designer on #713).

#### Scenario: Labels, offsets and order (Figma 615:24258, 615:24322)

- **GIVEN** the date is 25 November 2026 and the browser lists `Europe/Kiev`, `Asia/Calcutta`, `America/Sao_Paulo`, `Europe/Lisbon` and `Asia/Ho_Chi_Minh`, and reports its own zone as `Europe/Kiev`
- **WHEN** the menu opens with no query, in the light and the dark theme
- **THEN** "Your time zone" holds "Kyiv" `UTC+2`, and "All time zones" holds, in this order, "Sao Paulo" `UTC−3` (U+2212), "Lisbon" `UTC+0`, "UTC" `UTC+0`, "Kolkata" `UTC+5:30` and "Ho Chi Minh" `UTC+7`, with no second "Kyiv"; the trigger of a new report showed "Kyiv · UTC+2"

#### Scenario: Texts

- **WHEN** the menu is open
- **THEN** the search field's placeholder and name are "Search time zones", and a query "  Atlantis " with no match shows "No time zones match “Atlantis”."

### Requirement: Time zone search

A query SHALL match, case-insensitively, a row whose label, current name, or an old name that `ZONE_RENAMES` maps to it contains it, with "_" and a space alike. A query of an offset (an optional "UTC" or "GMT", a sign "+", "-" or "−", hours, optional ":" and minutes; spaces allowed) matches the rows of that offset: with hours only, every offset with that sign and those hours (`+5` matches UTC+5, UTC+5:30, UTC+5:45); with minutes, only that offset. Countries are not searched.

#### Scenario: Search by city, id, old name and offset

- **WHEN** the person types, in turn, "kyiv", "Kiev", "europe/kyiv", "ho chi", "+5:30", "UTC+2", "GMT+2", "+2" and "−3"
- **THEN** "kyiv", "Kiev" and "europe/kyiv" each show "Kyiv"; "ho chi" shows "Ho Chi Minh"; "+5:30" shows only rows of `UTC+5:30`; "UTC+2", "GMT+2" and "+2" each show exactly the rows of `UTC+2`, "Kyiv" among them; "−3" shows the rows of `UTC−3`; each time the list has no section and its first row is active

#### Scenario: Hours only

- **WHEN** the person types "+5"
- **THEN** the rows of `UTC+5`, `UTC+5:30` and `UTC+5:45` are listed and no other

#### Scenario: No country search

- **WHEN** the person types "Ukraine"
- **THEN** the menu shows "No time zones match “Ukraine”."

### Requirement: Stored and saved time zones

A new report SHALL start on the browser's zone, renamed (`Europe/Kyiv` where the browser reports `Europe/Kiev`). An existing report whose stored zone is an old name shows its current row ("Kyiv · UTC+2", the check on Kyiv). A choice sends the row's current name; choosing the row of the zone already stored, under either name, sends no `timezone`, so the stored value is kept.

#### Scenario: A new report in a browser with old names

- **GIVEN** a browser that reports its zone as `Europe/Kiev`
- **WHEN** an editor creates a report without touching Time zone
- **THEN** `POST /reports` is sent with `timezone: "Europe/Kyiv"`

#### Scenario: A stored old name

- **GIVEN** a saved report "Monday KPIs" whose stored `timezone` is `Europe/Kiev`
- **WHEN** an editor opens Edit report, opens Time zone, chooses "Kyiv" and presses Save with no other change
- **THEN** the trigger showed "Kyiv · UTC+2" with the check on "Kyiv", no `PATCH /reports/{id}` is sent (nothing changed, the dialog closes), and the report keeps `Europe/Kiev`

#### Scenario: A stored old name, changed

- **GIVEN** the same report stored with `Europe/Kiev`
- **WHEN** the editor chooses "Lisbon" and presses Save
- **THEN** `PATCH /reports/{id}` is sent with `timezone: "Europe/Lisbon"`

#### Scenario: Keyboard, screen reader and widths

- **WHEN** the report dialog is opened in the light and the dark theme, at 1440 px and at 375 px, and the person tabs to Time zone, presses ArrowDown, types "lisbon" and presses Enter
- **THEN** the trigger's accessible name is "Time zone Kyiv · UTC+2" before and "Time zone Lisbon · UTC+0" after, focus returned to the trigger, the menu fits the viewport with no horizontal page scroll, and the browser a11y suite finds no violation with the menu open

### Requirement: The Dashboard select

In a new report opened from "New report", Dashboard SHALL be the searchable select of `form-components` (`SelectInput` `searchable`, `SelectMenu` as the source picker in Ask AI), with these rules (#873 items 1 to 5 and her answers of 6 Dec):

- **Which dashboards.** Only the dashboards the caller can edit that have at least one `KpiCard` (a row of `GET /dashboards` whose `layout` holds an item with `type` `"KpiCard"`), newest change first (`updatedAt` descending, as the API orders them; ties by name, then id). A dashboard the caller cannot edit, or with no KPI card, SHALL NOT be listed, also when it is the only one.
- **A row.** The dashboard's title as the label and, as `trailing`, "<source> · <date of the last change>", for example "Sales CRM · 4 Dec". `<source>` is the name of the dashboard's source (`GET /sources`, by `sourceId`); `<date>` is `updatedAt` (the last stored version) in the viewer's time zone, written by the one formatter of `date-formats` (`formatDay`, "unless-current": day first, "4 Dec", and "4 Dec 2025" for another year than the current one). Two dashboards with the same title SHALL both be listed; the trailing text tells them apart. Only rows whose title, source name and date text are all the same as another row's SHALL show the time as well, "<source> · <date>, <time>" ("Shop orders · 4 Dec, 14:30"; "4 Dec 2025, 14:30" for another year; 24 hours, in the viewer's time zone, by `formatDayTime` of `date-formats`); the other rows show no time. No id is shown anywhere.
- **The trigger** SHALL read "<name> · <source>" (the label and the source name, without the date), through `valueText`; for a row that shows the time it SHALL read "<name> · <source> · <date>, <time>", for example "Sales overview · Shop orders · 4 Dec, 14:30".
- **No dashboard with KPI cards.** When the caller can edit no dashboard with a `KpiCard`, Dashboard SHALL be the read-only select of `form-components` ("The read-only select": no chevron, no list, in the tab order) showing "No dashboards with KPI cards"; the menu SHALL NOT open (a menu with only the pinned line looks broken); nothing is chosen; in place of Cards the dialog SHALL show "None of the dashboards you can edit has a KPI card. Add one to a dashboard first." (a line in `body`, `text-muted`); and "Create report" SHALL be disabled. The Reports page button "New report" says nothing about this.
- **The pinned line.** Under the search field, pinned (it does not scroll with the list), the `note` of the select: "Dashboards without KPI cards aren't listed." (`caption`, `text-subtle`). With no match for the query, the list SHALL show the message "No dashboard with KPI cards matches “<query>”." (`MenuMessage` `empty`), and the pinned line stays above it.
- **The search** matches the title, the source name and the date text (also the time of a row that shows it).

The read-only Dashboard (from the dashboard menu, and of a saved report) SHALL be unchanged: the title only, no chevron, no list.

#### Scenario: Only dashboards with KPI cards, newest first

- **GIVEN** an editor who can edit "Sales" (KPI cards, changed 4 Dec), "Ops" (KPI cards, changed 6 Dec) and "Charts only" (a line chart and a table), and can only view "Board" (KPI cards)
- **WHEN** the person opens the report dialog from "New report" and opens Dashboard
- **THEN** the list holds "Ops" and then "Sales" and no other row

#### Scenario: A row and the trigger

- **GIVEN** "Weekly sales" on the source "Sales CRM", last changed 4 Dec of this year
- **WHEN** Dashboard is opened, and the row is chosen
- **THEN** the row shows "Weekly sales" with "Sales CRM · 4 Dec" at its right, and the trigger then reads "Weekly sales · Sales CRM"

#### Scenario: The same name twice

- **GIVEN** two dashboards named "Weekly sales", on "Sales CRM" (4 Dec) and on "Shop DB" (20 Nov)
- **WHEN** Dashboard is opened
- **THEN** both rows are listed, with "Sales CRM · 4 Dec" and "Shop DB · 20 Nov" and no time, and no id is shown

#### Scenario: Identical rows show the time

- **GIVEN** two dashboards named "Sales overview" on "Shop orders", both last changed on 4 Dec of this year, at 14:30 and at 16:05, and a third, "Ops", on "Shop orders"
- **WHEN** Dashboard is opened, and the first is chosen
- **THEN** the two rows show "Shop orders · 4 Dec, 14:30" and "Shop orders · 4 Dec, 16:05", "Ops" shows its date without a time, and the trigger reads "Sales overview · Shop orders · 4 Dec, 14:30"

#### Scenario: Another year with the time

- **GIVEN** two identical rows last changed on 4 Dec of last year
- **WHEN** Dashboard is opened
- **THEN** their rows show "<source> · 4 Dec 2025, <time>" with the year of last year

#### Scenario: No dashboard has a KPI card

- **GIVEN** an editor who can edit only dashboards with no `KpiCard`
- **WHEN** the dialog is opened from "New report"
- **THEN** Dashboard is read-only and shows "No dashboards with KPI cards", pressing it or Enter or ArrowDown opens no menu, Cards shows "None of the dashboards you can edit has a KPI card. Add one to a dashboard first.", and "Create report" is disabled also with a name typed

#### Scenario: The pinned line stays

- **GIVEN** more dashboards than fit in the list
- **WHEN** Dashboard is opened and the list is scrolled
- **THEN** "Dashboards without KPI cards aren't listed." stays under the search field in `caption` and `text-subtle`, and does not scroll with the rows

#### Scenario: No match

- **WHEN** the person types "zzz" in the search field of Dashboard
- **THEN** the list shows "No dashboard with KPI cards matches “zzz”.", the pinned line is still shown, and the value is unchanged

#### Scenario: Read-only from the dashboard menu

- **WHEN** the dialog opens from "Email report…" of the dashboard "Shop sales"
- **THEN** Dashboard is read-only and shows "Shop sales", as before

#### Scenario: No new request for the list

- **WHEN** the report dialog opens from "New report"
- **THEN** the dashboards come from one `GET /dashboards` and the sources from one `GET /sources`, and no `GET /dashboards/{id}` is sent for any row

### Requirement: The cards of a dashboard with no KPI card

Opened from the "Email report…" item of a dashboard's ⋯ menu, a dashboard with no `KpiCard` SHALL keep the item enabled (a disabled menu item gives no reason, and a tooltip on it works neither by touch nor by keyboard) and the dialog SHALL open. The Dashboard field is read-only. In place of Cards (the SegmentedControl, the list and the hint) the dialog SHALL show "This dashboard has no KPI cards. Add one to email this dashboard." (a line in `body`, `text-muted`), and "Create report" SHALL be disabled. The same line replaces the cards of an existing report whose dashboard has lost its last KPI card, with Save as usual (the name, schedule and recipients can still change) and Preview email and Send test unchanged; when that report is already in the `no_widgets` error ("No cards to send"), only the error Notice SHALL be shown and the line SHALL be left out, as they say the same thing. The cards of "Choose cards" are only `KpiCard`s. The checked cards of "Choose cards" SHALL start from `report.widgetIds` without the ids that are no longer a `KpiCard` of the dashboard (deleted, or changed to another type), and a save SHALL send only ids that are `KpiCards` of the dashboard, so that a deleted card cannot cause `422` `not_reportable`.

#### Scenario: The menu item stays enabled

- **GIVEN** a dashboard of a line chart and a table, and an editor
- **WHEN** the editor opens ⋯ of the dashboard
- **THEN** "Email report…" is shown, enabled and not `aria-disabled`

#### Scenario: The dialog explains

- **WHEN** "Email report…" is chosen on that dashboard and a name is typed
- **THEN** the dialog "Email report" opens, Dashboard is read-only, Cards shows no SegmentedControl and instead "This dashboard has no KPI cards. Add one to email this dashboard.", and "Create report" is disabled

#### Scenario: A saved report whose dashboard lost its last KPI card

- **GIVEN** a saved report on a dashboard whose last KPI card was deleted, not in the `no_widgets` error
- **WHEN** it is opened as "Edit report", the name is changed and "Save" is pressed
- **THEN** Cards shows "This dashboard has no KPI cards. Add one to email this dashboard." in place of the cards, Save is enabled, and the save is sent as usual

#### Scenario: No duplicate of the error

- **GIVEN** the same report in the `no_widgets` error
- **WHEN** it is opened as "Edit report"
- **THEN** the error Notice "No cards to send" is shown and the line "This dashboard has no KPI cards. Add one to email this dashboard." is not

#### Scenario: A deleted card is not sent

- **GIVEN** a saved report on "Choose cards" with the cards "Orders" and "Revenue", and "Revenue" deleted from the dashboard
- **WHEN** the report is opened, a card "Refunds" is checked and Save is pressed
- **THEN** one checkbox per remaining `KpiCard` is shown, `PATCH /reports/{id}` carries `widgetIds` of "Orders" and "Refunds" only, and the answer is not `422` `not_reportable`

#### Scenario: Only KPI cards are listed

- **GIVEN** a dashboard of two `KpiCard`s and a line chart
- **WHEN** Cards is set to "Choose cards"
- **THEN** two checkboxes are shown, one per `KpiCard`

### Requirement: When nothing can send the report

When email is not available (`jobs.email.available` false) and no webhook can be chosen (`jobs.webhooks.available` false, or `GET /webhooks` returns none), the report dialog, new or saved, SHALL show one `Notice` with tone warning at the top of the dialog, first, above the paused and error Notices of a saved report and above Name, in place of the Email field and the Webhooks list (#873 items 8 to 10 and her answer of 6 Dec). While it is shown, the per-channel warnings of the report (`report.warnings`) SHALL be hidden, as they repeat it; the paused and error Notices stay:

- the title is "A report can't be sent yet" in a new report and "This report can't be sent" in a saved one;
- the body for an `admin` is "Email isn't set up on this server and there are no webhooks. Set up email on the server, or add a webhook in Settings → Webhooks." where "Settings → Webhooks" is a link to `#/settings/webhooks`;
- the body for an `editor` is "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook." with no link.

"Create report" (new), "Save" and "Send test" (saved) SHALL be disabled while this Notice is shown and carry the tooltip "Nothing can send this report". "Preview email" SHALL stay enabled (it sends nothing). Each of the three buttons SHALL be `aria-disabled="true"` rather than `disabled`, so that it can take keyboard focus and the tooltip shows on focus and on hover; pressing it does nothing. A saved report SHALL still be paused, resumed or deleted from its row menu on the Reports page. The refusal `channel_unavailable` of the server is the reason: an enabled button would only fail. The error "Add at least one address or one webhook" SHALL be shown only when at least one channel exists and the person pressed "Create report" or "Save" with no address and no webhook chosen. When only one of the two channels exists the dialog shows that channel's field as before and no Notice.

#### Scenario: Admin, new report

- **GIVEN** email is off, `jobs.webhooks.available` is true and no webhook exists, and the caller is an `admin`
- **WHEN** the report dialog opens from "New report"
- **THEN** the first thing in the dialog is a warning Notice titled "A report can't be sent yet" with the body "Email isn't set up on this server and there are no webhooks. Set up email on the server, or add a webhook in Settings → Webhooks.", "Settings → Webhooks" is a link to `#/settings/webhooks`, there is no Email field and no Webhooks list

#### Scenario: Editor, saved report

- **GIVEN** the same server and an `editor`
- **WHEN** a saved report is opened from its row
- **THEN** the Notice is titled "This report can't be sent" with the body "Email isn't set up on this server and there are no webhooks. Ask an admin to set up email or add a webhook." and no link

#### Scenario: The button says why

- **GIVEN** the Notice is shown and Name is filled
- **WHEN** the person hovers "Create report", and again focuses it with Tab
- **THEN** the tooltip "Nothing can send this report" shows each time, the button is `aria-disabled="true"`, and pressing it or Enter sends no request

#### Scenario: The Notice comes first and hides the warnings

- **GIVEN** a saved report that is paused for a reason other than `manual`, with a `report.warnings` entry for a channel, on a server where nothing can send it
- **WHEN** the report is opened
- **THEN** the order is the "This report can't be sent" Notice, then the paused Notice, and no per-channel warning is shown; when the report is in `error`, its error Notice stays under the first Notice in the same way

#### Scenario: Send test is disabled, Preview is not

- **GIVEN** the Notice is shown for a saved report
- **WHEN** the person hovers "Send test" and focuses it with Tab, presses it, and then presses "Preview email"
- **THEN** the tooltip "Nothing can send this report" shows each time, "Send test" is `aria-disabled="true"` and sends no request, and "Preview email" sends `POST /reports/{id}/run` once and shows the preview

#### Scenario: A saved report can still be paused or deleted

- **GIVEN** a saved report on that server
- **WHEN** its ⋯ row menu is opened
- **THEN** "Pause" or "Resume" and "Delete report" are offered as before

#### Scenario: One channel exists

- **GIVEN** email is off and one webhook exists
- **WHEN** the dialog opens
- **THEN** there is no Notice, the info Notice of email off and the Webhooks list are shown as before, and "Create report" follows the Name rule only

#### Scenario: The error needs a channel

- **GIVEN** email is on and Name is filled
- **WHEN** "Create report" is pressed with no address and no webhook
- **THEN** the error "Add at least one address or one webhook" is shown as before, and no `POST /reports` is sent

### Requirement: Icons of the report menu

In the ⋯ menu of a report row each action SHALL have a leading icon, as in the Alerts menu: Preview email `mail`, Send test `send`, Run history `rotate-ccw`, Pause `pause` and Resume `play`. Delete report keeps `trash` at its right. The items, their order and their names do not change.

#### Scenario: A paused report

- **WHEN** an editor opens the ⋯ of a paused report
- **THEN** Preview email, Send test, Run history and Resume show `mail`, `send`, `rotate-ccw` and `play` before their labels
