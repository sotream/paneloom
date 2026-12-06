## MODIFIED Requirements

### Requirement: The Reports page

`#/alerts/reports` SHALL show the same page and tabs and, while the caller sees at least one report, "New report" (a secondary `m` button with the `plus` icon, `app-navigation` "The tab bar") at the right of the tab bar, with no toolbar row, and a table of `ReportRow`s `space-7` under the tab bar (all pages of `GET /reports`), sorted error, ok, paused, then by name. A row SHALL show the following columns.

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

A row SHALL open the report dialog for editing. With no report, the tab SHALL show an `EmptyState` with the heading "No reports yet", the body "A report emails a dashboard's KPI cards on a schedule. Start one here or from a dashboard: ⋯ → Email report." and the button "New report", which opens the report dialog as the tab bar's button does; the tab bar then shows no action, so "New report" is on the page once.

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

