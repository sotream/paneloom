## ADDED Requirements

### Requirement: The Excluded rows list

`#/sources/<id>` SHALL show, when the source has a `leave_out` rule, a section “Excluded rows” under “Value rules”: a table like the other page tables with the columns Column, Excluded, Rows, Excluded by, and the action `Include again` for an `editor` or `admin`, one row per rule. An inactive rule is greyed.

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
