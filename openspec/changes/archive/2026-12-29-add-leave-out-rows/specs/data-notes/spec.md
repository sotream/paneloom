## ADDED Requirements

### Requirement: Notes for left-out rows

A widget whose query had rows left out SHALL show "<n> <noun> dated after today excluded" or "<n> values of <value> excluded", with `n` counted under the widget's own filters, in place of that finding's unusual-row note. With `n` 0 there is no note. It does not count toward the limit of two data-quality notes. A KPI card shows it whole on its own line under the change.

#### Scenario: After Exclude

- **WHEN** 3 future tickets are excluded from a count
- **THEN** its note reads "3 tickets dated after today excluded"

#### Scenario: A range without them

- **WHEN** a date filter already drops those tickets
- **THEN** no note shows

#### Scenario: After Keep

- **WHEN** an editor presses `Keep`
- **THEN** the note "3 tickets are dated after today" stays
