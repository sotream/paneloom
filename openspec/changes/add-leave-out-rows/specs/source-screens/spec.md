## ADDED Requirements

### Requirement: The Excluded rows list

`#/sources/<id>` SHALL show, with a `leave_out` rule, “Excluded rows” under “Value rules”: a 772 px table (less in a narrow window): Column, Excluded (“Value of <value>” or “Dated after today”), Rows, Excluded by (“<name> · <date>”, muted), and a quiet `Include again` (`ghost`, no icon) for an `editor` or `admin`, one row per rule. An inactive rule is greyed.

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
