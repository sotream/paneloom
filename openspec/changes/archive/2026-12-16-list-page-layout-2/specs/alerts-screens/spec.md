## MODIFIED Requirements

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

