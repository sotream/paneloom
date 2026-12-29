# row-rules Specification

## Purpose
TBD - created by archiving change add-leave-out-rows. Update Purpose after archive.

## Requirements

### Requirement: A decision about unusual rows is stored per source

A row rule SHALL hold the source, table, column, `test` (`after_today`, or `nines` with its number), `kind` (`leave_out` or `keep`), actor, time, dashboard and version. It SHALL be stored in the application database only, deleted with its source, and sent to no model. A source SHALL hold at most one rule per column, test and number.

#### Scenario: Two dashboards

- **GIVEN** a `leave_out` rule made on one dashboard
- **WHEN** a widget of another dashboard on the same table is run
- **THEN** it skips the same rows

### Requirement: Leave-out rules apply wherever a query is compiled

Every place that applies value rules SHALL also apply the active `leave_out` rules of the source: runs, filter options, exports, alerts, reports, cost checks, Show query and Copy for AI. A rule is read at the time of the run. `after_today` SHALL compare with the UTC day of that run, so a row counts again once its day has come.

#### Scenario: Exclude future tickets

- **GIVEN** a rule `after_today` on `tickets.created_at`
- **WHEN** a count of tickets runs on 27 Dec 2026
- **THEN** the 3 tickets of January 2027 are not counted and Show query has the condition

#### Scenario: The day comes

- **WHEN** the same widget runs in February 2027
- **THEN** those tickets are counted

### Requirement: An inactive row rule

A rule whose table or column is gone, hidden, or no longer of a fitting type (`date` or `timestamp` for `after_today`, `number` for `nines`) SHALL be ignored by queries and kept in the store. It applies again when the column returns. Replace file SHALL NOT delete rules.

#### Scenario: A file without the column

- **WHEN** the file is replaced by one without `created_at`
- **THEN** widgets run with no condition from the rule

### Requirement: Routes of row rules

`GET /api/v1/sources/:id/row-rules` SHALL list the `leave_out` rules with `id`, `table`, `column`, `test`, `value`, `active`, `actor`, `createdAt`, `rows` (rows it drops now) and `dashboards` (dashboards of the source that read the table, hidden ones counted, none named), to anyone who can use the source. `DELETE …/row-rules/:ruleId` SHALL need `editor` or `admin` with use access, answer `204` and write an Activity row; an unknown rule is `404` `rule_not_found`. No route creates a rule.

#### Scenario: A viewer

- **WHEN** a viewer sends `DELETE`
- **THEN** the answer is `403` and the rule stays

### Requirement: Row rules in Activity

An exclusion, a keep, an include-again and an undo SHALL each write one audit row of kind `settings` with the text "Rows excluded by “<column>” (<source>)", "Rows kept by “<column>” (<source>)", "Rows included again by “<column>” (<source>)" or "Row rule undone in “<column>” (<source>)". The text SHALL hold no value and no count.

#### Scenario: An exclusion

- **WHEN** an editor excludes rows
- **THEN** Activity has the first text, with the actor and the dashboard

### Requirement: The run result says what was left out

For each active rule on the widget's base table that drops rows of its query, the run result's `unusual` SHALL carry the entry of `unusual-rows` with `leftOut: true` and `count` the rows dropped under the widget's own filters, in place of the unflagged entry for the same finding. A `Filter` widget carries none. A failed count leaves the entry out and never fails the run.

#### Scenario: A KPI after Exclude

- **WHEN** a count of tickets is run with 3 rows dropped
- **THEN** `unusual` has one `after_today` entry with `leftOut: true` and `count` 3
