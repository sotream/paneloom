## ADDED Requirements

### Requirement: Notes for left-out rows

A widget whose query had rows left out SHALL show "<n> <noun> dated after today left out" or "<n> values of <value> left out", with `n` counted under the widget's own filters, in place of that finding's unusual-row note. With `n` 0 there is no note. It does not count toward the limit of two data-quality notes.

#### Scenario: After Leave out

- **WHEN** 3 future tickets are left out of a count
- **THEN** its note reads "3 tickets dated after today left out"

#### Scenario: A range without them

- **WHEN** a date filter already excludes those tickets
- **THEN** no note shows
