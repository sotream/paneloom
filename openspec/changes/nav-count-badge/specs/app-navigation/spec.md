## ADDED Requirements

### Requirement: The Alerts item and tabs count what needs attention

For an `editor` or an `admin`, the app SHALL read three counts of the jobs the person can see: enabled alerts in `triggered`, enabled alerts in `error`, and enabled reports in `error`, each with the list filters (`enabled=true`, `state`) and `limit=100`. The Alerts item of the top bar and of the narrow menu SHALL carry their sum as its `NavItem` count; on the Alerts page the Alerts tab SHALL carry the two alert counts and the Reports tab the report count. Each `countLabel` SHALL be "1 needs attention" or "<n> need attention". The counts SHALL be read when the app opens, every 60 seconds while the document is visible, when the document becomes visible again, and after the person pauses, resumes, deletes or runs a job on the Alerts page; nothing SHALL be requested while the document is hidden. A failed read SHALL keep the last counts. A `viewer` has no Alerts item and the app SHALL NOT request the counts. This replaces the sentence "The nav item's count badge is out of scope and waits for the designer." of `alerts-ui`.

#### Scenario: Alerts and a report

- **WHEN** an editor can see two `triggered` alerts, one `error` alert, one `triggered` alert with `enabled: false`, and one `error` report
- **THEN** the Alerts item shows 4 and its name is "Alerts, 4 need attention"; on the Alerts page the Alerts tab shows 3 and the Reports tab 1

#### Scenario: All OK

- **WHEN** every job the person can see is `ok`, paused, or a report whose last run was partial or skipped
- **THEN** the Alerts item and both tabs have no badge

#### Scenario: Refresh

- **WHEN** the tab is visible for 60 seconds, then hidden for 5 minutes, then visible again
- **THEN** the counts were read at the minute, not while hidden, and again on becoming visible

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** there is no Alerts item and no request for the counts
