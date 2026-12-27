## ADDED Requirements

### Requirement: The Left-out rows list

`#/sources/<id>` SHALL show, when the source has a `leave_out` rule, a section "Left-out rows" under "Value rules": one row per rule, "<column>: dated after today" or "<column>: values of <value>", with `Remove` for an `editor` or `admin`. An inactive rule is greyed. `Remove` behaves as in the Value rules list.

#### Scenario: Remove

- **WHEN** an editor presses `Remove`
- **THEN** the row goes and widgets count the rows on their next run
