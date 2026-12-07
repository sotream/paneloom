# run-history Specification

## Purpose
TBD - created by archiving change run-history-panel. Update Purpose after archive.

## Requirements

### Requirement: Run history in the row menu

This requirement extends `alerts-screens` "The Alerts page" and "The Reports page" without restating them. The row ⋯ menu SHALL get the item "Run history" between "Send test" and "Pause" (or "Resume"): on an `AlertRow` the menu becomes Run now, Send test, Run history, Pause or Resume, Delete alert; on a `ReportRow` it becomes Preview email, Send test, Run history, Pause or Resume, Delete report. Run history SHALL read nothing until it is chosen, and choosing it SHALL change no job, start no run and send nothing.

#### Scenario: The alert menu

- **WHEN** an editor opens the ⋯ of an alert row
- **THEN** the items are Run now, Send test, Run history, Pause, Delete alert, in that order

#### Scenario: The report menu

- **WHEN** an editor opens the ⋯ of a paused report row
- **THEN** the items are Preview email, Send test, Run history, Resume, Delete report, in that order

#### Scenario: Opening reads only

- **WHEN** Run history is chosen
- **THEN** the only requests are `GET` requests, the first of them `GET /api/v1/alerts/{id}/runs?limit=50` (or `/reports/{id}/runs`), and no `POST`, `PATCH` or `DELETE` is sent

### Requirement: The run history panel

Run history SHALL open a side panel 440 px wide at the right of the Monitoring page, over the list, with `shadow-popover`, as tall as the window under the top bar. It is the same panel for an alert and a report. While it is open the row it belongs to SHALL stay highlighted. The panel SHALL be a non-modal `dialog` named by the job's name, and focus moves into it when it opens. The close button (×, "Close") and Escape SHALL close it and return focus to the row's ⋯ button. Choosing Run history on another row SHALL show that job in the same panel. Below 480 px the panel SHALL be as wide as the window. While the runs load, the panel SHALL show a skeleton. A failed read SHALL show a `Notice` error "The run history could not be loaded." with "Try again".

#### Scenario: Open and close

- **WHEN** an editor chooses Run history on the alert "Refund rate high", then presses Escape
- **THEN** a 440 px panel named "Refund rate high" opens at the right with the row highlighted, and after Escape the panel is gone, the highlight too, and focus is on that row's ⋯ button

#### Scenario: A failed read

- **GIVEN** `GET /api/v1/alerts/{id}/runs` answers `500`
- **WHEN** Run history is chosen
- **THEN** the panel shows "The run history could not be loaded." and "Try again", and "Try again" reads the runs again

### Requirement: The panel header and summary

The header SHALL show the job's name in `title`, and under it in `label` / `text-muted` "Run history · <dashboardTitle> · <widget title>" for an alert, and "Run history · <dashboardTitle> · <n> cards" for a report (`cards` of the report view). The summary SHALL then show:

- the job's `JobState` and, for an alert, "since <HH:mm of `stateSince`> · last value <`lastValue` formatted like the widget>" ("since 09:12 · last value 4.4%"); for a report, the words of its Last sent cell on the Reports page, with a failed run as "failed today at 07:00" (from `lastRun`);
- the rule in words: for an alert, the condition as the Condition column writes it, "checked " and the Checks text in lower case, and "sends to " and the channels ("Refund rate > 3% · checked every 15 min · sends to 1 address and Ops channel"); for a report, the schedule in words with its time zone, then the channels ("Every day at 07:00, Europe/Kyiv · sends to 2 addresses and Ops channel").

The channels SHALL be "1 address" or "<n> addresses" (from `recipients`), and each webhook destination by its name from `GET /webhooks` (from `webhookIds`), joined by ", " and a final " and ".

#### Scenario: An alert

- **GIVEN** the alert "Refund rate high" on "Shop sales" · "Refund rate", triggered since 09:12 with `lastValue` 0.044 on a percent widget, `> 0.03`, every 15 min, one address and the destination "Ops channel"
- **WHEN** its panel opens
- **THEN** the header reads "Refund rate high" over "Run history · Shop sales · Refund rate", and the summary shows Triggered, "since 09:12 · last value 4.4%" and "Refund rate > 3% · checked every 15 min · sends to 1 address and Ops channel"

#### Scenario: A report

- **GIVEN** the report "Morning KPIs" on "Shop sales" with 4 cards, daily at 07:00 in `Europe/Kyiv`, two addresses and "Ops channel", whose last scheduled run today at 07:00 was `error`
- **WHEN** its panel opens
- **THEN** the header reads "Run history · Shop sales · 4 cards", and the summary shows Error, "failed today at 07:00" and "Every day at 07:00, Europe/Kyiv · sends to 2 addresses and Ops channel"

### Requirement: The list of runs

The panel SHALL list the runs of `GET /api/v1/alerts/{id}/runs` or `GET /api/v1/reports/{id}/runs` newest first, read 50 at a time (`limit=50`, then `offset=<next>`). The runs SHALL be grouped by the day of `scheduledFor` in the viewer's time zone, under the headings "Today", "Yesterday", then the date ("25 Nov", with the year, "25 Nov 2025", when it is not this year; `date-formats` "The year"). While `next` is not `null`, a secondary `s` button "Load older runs" SHALL be under the list and read the next page into it. Under the list SHALL be the caption "Paneloom keeps the last 100 runs of each alert." (for a report "of each report."), the number being the frontend constant `RUNS_KEPT` with the value of the backend's `RUNS_KEPT` (`jobs/runs.ts`). A job with no run SHALL show, in place of the list, "Not checked yet. The first check is at <HH:mm of `nextRunAt`>." for an alert and "Not sent yet. The first report goes on <Mon, 1 Dec> at <08:30>." for a report, from `nextRunAt` in the viewer's time zone; with no `nextRunAt` (a paused job), only the first sentence.

#### Scenario: Two pages

- **GIVEN** an alert with 80 runs
- **WHEN** its panel opens and "Load older runs" is pressed
- **THEN** the first read is `limit=50` and shows 50 runs and the button; the second is `offset=50` and adds 30, and then the button is gone and the caption "Paneloom keeps the last 100 runs of each alert." stays

#### Scenario: Days

- **GIVEN** a viewer in `Europe/Kyiv` and runs at 23:30 UTC yesterday and 08:00 UTC today
- **WHEN** the list is shown
- **THEN** both are under "Today" (01:30 and 10:00 local), and a run three days ago is under its short date

#### Scenario: No run yet

- **GIVEN** a new alert with no run and `nextRunAt` today at 10:15 local
- **WHEN** its panel opens
- **THEN** it reads "Not checked yet. The first check is at 10:15." and shows no list and no "Load older runs"

#### Scenario: A first report on another year

- **GIVEN** a report with no run whose `nextRunAt` is Mon 4 Jan 2027 at 08:30 in the viewer's zone, on 28 Dec 2026
- **WHEN** its panel opens
- **THEN** it reads "Not sent yet. The first report goes on Mon, 4 Jan 2027 at 08:30."

#### Scenario: A run of last year

- **GIVEN** a run on 30 Dec 2025 and today is 4 Dec 2026
- **WHEN** the list is shown
- **THEN** its group is headed "30 Dec 2025" and a run on 25 Nov 2026 is under "25 Nov"

### Requirement: A run row

Each run SHALL be one `RunRow` (`alert-components`) with:

- **Time**: `scheduledFor` as `HH:mm` in the viewer's time zone, in tabular figures.
- **Status**, the first that applies: `trigger` `manual`: the `RunTag` "Run now"; `status` `skipped`: "Skipped"; `status` `no_data`: "No data"; `status` `partial`: "Partial"; otherwise for an alert the `JobState` of `stateAfter` (OK, Triggered, Error), and for a report the `JobState` OK or Error by `status`. For an alert whose `stateBefore` differs from `stateAfter`, the change in words beside it ("OK → Triggered"). An alert run with `status` `error` shows the state Error even when its `stateAfter` is `ok` (a failed check is not a healthy one).
- **Value line**. An alert: `value` formatted like the widget, " · ", and the comparison in words: "above <threshold>" when `conditionMet` and `stateBefore` is not `triggered`, "still above <threshold>" when `conditionMet` and `stateBefore` is `triggered`, "back under <threshold>" when not `conditionMet` and `stateBefore` is `triggered` ("4.2% · above 3%", "4.4% · still above 3%", "2.7% · back under 3%"), with "under" and "above" swapped for `<` and `≤`, and for `=` and `≠` the sign and the threshold in place of "above" ("= 100", "still ≠ 100"); in any other case the formatted value alone; an `error` run: "Couldn't check". A report: "<ok + no data> of <all> cards" counted from `items` ("4 of 5 cards"); an `error` run "No card could be read"; a `skipped` run "Not sent".
- **Note line**, what happened to the notice:
  - deliveries: "Sent to " and the channels that were sent, and, when some were not, ". " and those channels and " failed" ("Sent to 1 address and Ops channel", "Sent to 1 address. Ops channel failed"); a delivery `failed`, `blocked` or `dropped` counts as failed, and while any delivery is `pending` the note reads "Sending to " and those channels; a webhook whose destination is no longer listed is named "a deleted webhook";
  - a delivery with `event` `alert.still_triggered`: "Reminder sent: triggered for over <the alert's reminder interval in words>" ("Reminder sent: triggered for over an hour");
  - an `error` run: the short text of its `errorClass` (`ERROR_CLASSES`) and the tries, "Source unreachable · 3 tries. Nothing was sent." ("1 try" for one);
  - a `manual` run: "Run now: the state was kept, nothing sent" (the run does not record who ran it, so no name is shown);
  - a `skipped` report run: "Paneloom was down at <HH:mm of `scheduledFor`> and came back more than <grace> later, so this one was not sent", where <grace> is the report's `misfireGraceMinutes` (`jobs-api` "The report view names the misfire grace") in words: whole hours as "1 hour" or "<n> hours", otherwise "<n> minutes"; with 0 the words are "came back later". An alert has no skipped run, because missed checks fold into one check.
- **Icons** at the right: `mail` when the run has an `email` delivery, `webhook` when it has a `webhook` delivery, each in `status-error` when one of its deliveries is `failed`, `blocked` or `dropped`; then a chevron that opens the details.

Channels are named as in "The panel header and summary": email deliveries are counted ("1 address", "2 addresses", one row per recipient), a webhook delivery is named by the destination of its `target`.

#### Scenario: A trigger that was sent

- **GIVEN** a scheduled run at 09:12 with `value` 0.042, `conditionMet` true, `stateBefore` `ok`, `stateAfter` `triggered`, one `email` and one `webhook` delivery to "Ops channel", both `sent`
- **WHEN** the row is shown
- **THEN** it reads "09:12", Triggered, "OK → Triggered", "4.2% · above 3%", "Sent to 1 address and Ops channel", and the mail and webhook icons, neither in `status-error`

#### Scenario: A failed webhook

- **GIVEN** the same run with the webhook delivery `failed`
- **THEN** the note reads "Sent to 1 address. Ops channel failed" and the webhook icon is in `status-error`

#### Scenario: An error run

- **GIVEN** a run with `status` `error`, `errorClass` `source_unreachable`, `attempts` 3 and no delivery
- **THEN** the value line reads "Couldn't check" and the note "Source unreachable · 3 tries. Nothing was sent."

#### Scenario: A failed check whose state is still OK

- **GIVEN** a scheduled alert run with `status` `error` and `stateAfter` `ok` (the alert has not yet failed enough times in a row to be in Error)
- **THEN** its status is Error, not OK, with no change shown

#### Scenario: Run now

- **GIVEN** a run with `trigger` `manual`
- **THEN** its status is the tag "Run now" and its note "Run now: the state was kept, nothing sent", with no person's name

#### Scenario: A skipped report

- **GIVEN** a report run at 07:00 with `status` `skipped`, on a report whose `misfireGraceMinutes` is 360, and one on a server with 90
- **THEN** its status is "Skipped", its value line "Not sent" and its note "Paneloom was down at 07:00 and came back more than 6 hours later, so this one was not sent", and the other note says "more than 90 minutes later"

### Requirement: Quiet checks fold

Two or more consecutive scheduled alert runs of one day with `status` `ok`, the same `stateBefore` and `stateAfter`, and no delivery SHALL fold into one `RunGroup` line: the time of the earliest, then "<n> checks until <HH:mm of the latest> · OK, nothing sent" for `ok`, "· still triggered, quiet time: nothing sent" when `stateAfter` is `triggered` and the runs are `suppressed`, and "· still triggered, nothing sent" when `stateAfter` is `triggered` and they are not. A group SHALL NOT cross a day heading. Activating the group SHALL open it into its rows, and again close it. The folding is done in the browser over the runs that are loaded; loading an older page MAY extend the last group.

#### Scenario: Twelve quiet checks

- **GIVEN** twelve scheduled `ok` runs from 06:00 to 08:45 with `stateBefore` and `stateAfter` `ok` and no delivery
- **THEN** one line reads "06:00" and "12 checks until 08:45 · OK, nothing sent", and opening it shows the twelve rows

#### Scenario: Quiet time

- **GIVEN** six scheduled runs up to 10:30 that stay `triggered`, are `suppressed` and have no delivery
- **THEN** one line reads "6 checks until 10:30 · still triggered, quiet time: nothing sent"

#### Scenario: A change breaks the group

- **GIVEN** five quiet `ok` runs, then one that triggers, then four quiet runs
- **THEN** there are two groups and the triggering run between them as its own row

#### Scenario: Midnight

- **GIVEN** quiet runs from 23:00 yesterday to 01:00 today in the viewer's zone
- **THEN** they form one group under "Today" and one under "Yesterday"

### Requirement: Run details

The chevron of a run SHALL open its details below it on `surface-sunken`, as label and value pairs:

- "Checked": `startedAt`, and "due" `scheduledFor`, as local times;
- "Value" (alert): the formatted `value` and the condition in brackets, "4.2% (Refund rate > 3%)";
- "Tries": `attempts`;
- one line per channel: email as "Email: Sent to 1 address at 09:12" (the `sentAt` of the latest sent email delivery); a webhook by its destination's name, "Ops channel: " and the words of `channelStatus` for the delivery's `status` and `errorClass`, with "after <attempts> tries" for a failed one; when the delivery has an `httpStatus` (`jobs-api` "A delivery says what the receiver answered") and is not `sent`, the reason SHALL be "the server answered <httpStatus>" ("Ops channel: Failed after 3 tries: the server answered 502"), otherwise the words of `channelStatus` ("Ops channel: Failed after 3 tries: the receiver didn't answer in time"); in `status-error` when it is not `sent`;
- "Dashboard version": `dashboardVersion`;
- for a report, a "Cards" group with each of `items`: its title and its `formatted` value, or "No data" for `no_data`, or "Couldn't read" for `unavailable`;
- the action, a ghost `s` button: "Open widget" (alert), which goes to `#/dashboards/<dashboardId>/alerts/<widgetId>/<alertId>`, or "Preview this email" (report), which opens the report dialog's preview.

The details SHALL show no address, URL, SQL or error message (the run holds none).

#### Scenario: Alert details

- **GIVEN** the run of "A trigger that was sent" with `startedAt` 09:12:04, `attempts` 1 and `dashboardVersion` 7
- **WHEN** its chevron is activated
- **THEN** the details show "Checked" 09:12 (due 09:12), "Value" "4.2% (Refund rate > 3%)", "Tries" 1, "Email: Sent to 1 address at 09:12", "Ops channel: Sent", "Dashboard version" 7 and "Open widget"

#### Scenario: Report details

- **GIVEN** a `partial` report run with the items "Revenue" `ok` "$12,400", "Orders" `no_data` and "Refunds" `unavailable`
- **THEN** the "Cards" group lists "Revenue $12,400", "Orders No data" and "Refunds Couldn't read", and the action is "Preview this email"
