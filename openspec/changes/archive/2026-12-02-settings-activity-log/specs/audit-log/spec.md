## ADDED Requirements

### Requirement: A rejected entry names its reason

This requirement extends "What is recorded", "Exports are recorded" and "Jobs and notifications are recorded" without restating them. An entry whose `status` is `rejected` SHALL carry `reason`, the class of the refusal: `budget_exceeded` when the source's budget was spent, `query_rejected` when the compiler or the read-only check refused the query. The run path SHALL write it with the entry, from the class it already has. Every other entry, and every entry written before this change, SHALL have no reason. `GET /api/v1/runs` SHALL return `reason` when it is set and leave the key out otherwise. It SHALL be one of these fixed codes, never a message, a value, SQL or a name. One migration (the next free number) SHALL add the nullable column `audit.reason` (`text`, checked to be one of the codes), additive, with the fixture of the store before it as `internal-store` and `upgrade-test` require. Nothing is written to a user data source, and there is still no way to change an entry.

#### Scenario: A spent budget

- **GIVEN** a source whose budget is spent
- **WHEN** a widget of it is run
- **THEN** `GET /api/v1/runs?kind=run` lists the entry with `status` `rejected` and `reason` `budget_exceeded`

#### Scenario: Other entries

- **WHEN** an `ok` run, a `refused` run and a `generate` entry are listed
- **THEN** none of them has the key `reason`

#### Scenario: Older entries

- **WHEN** the migration runs on the fixture of the store before it
- **THEN** it is applied, the old migrations keep their checksums, and the old rejected entries are listed without `reason`

### Requirement: An entry names its widget

This requirement extends "Reading the log" without restating it. An entry of `GET /api/v1/runs` that has a `widgetId` SHALL also hold `widgetTitle`: the title of that widget in the current version of the entry's dashboard, resolved when the log is read (one join for the page, not one read per entry). When the dashboard or the widget no longer exists, the key SHALL be left out. Nothing is stored for it: no column, no migration, no write. The entry still holds no result row or sample value; a widget title is a label the admin can already read.

#### Scenario: A widget that exists

- **GIVEN** a `run` entry of the widget `leads-total`, whose title in the dashboard's current version is "Leads this month"
- **WHEN** the log is read
- **THEN** the entry has `widgetId` `leads-total` and `widgetTitle` "Leads this month"

#### Scenario: A widget that is gone

- **GIVEN** the widget was removed from the dashboard after the entry was written, and another entry's dashboard was deleted
- **WHEN** the log is read
- **THEN** both entries keep their `widgetId` and have no `widgetTitle`

#### Scenario: The title follows the dashboard

- **WHEN** the widget is renamed after the entry was written and the log is read again
- **THEN** `widgetTitle` is the new title
