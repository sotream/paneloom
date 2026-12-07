## MODIFIED Requirements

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
