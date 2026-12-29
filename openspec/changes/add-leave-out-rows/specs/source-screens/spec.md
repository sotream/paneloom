## ADDED Requirements

### Requirement: The Excluded rows list

With a `leave_out` rule `#/sources/<id>` SHALL show “Excluded rows” under “Value rules”: a muted `body` line “Dashboards on this source calculate without these rows. The rows stay in the file.” (“source” for a database), then a table, one row per rule: Column (190 px), Excluded (180; “Value of <value>” or “Dated after today”), Rows (80), Excluded by (180; “<name> · <date>”, muted) and, for an `editor` or `admin`, a `ghost` `Include again` (140). An inactive rule is greyed.

#### Scenario: A viewer

- **WHEN** a viewer opens the source page
- **THEN** the table shows with no `Include again`

### Requirement: Include again asks first

`Include again` SHALL send nothing until confirmed in a dialog: title “Include <n> <noun> dated after today again?” (for a value, “Include <n> <noun> with <column> of <value> again?”), text “The numbers will change in <k> dashboard(s). Your file stays as it is.” (“database” for a database; no first sentence with none), buttons `Cancel` and `Include again`.

#### Scenario: Include again

- **GIVEN** 3 future tickets excluded, read by 2 dashboards
- **WHEN** an editor presses `Include again`
- **THEN** the title reads “Include 3 tickets dated after today again?” and nothing is sent before the confirmation

#### Scenario: Confirmed

- **WHEN** the editor confirms
- **THEN** the row goes and widgets count the rows on their next run
