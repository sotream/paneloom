## Decision

Compare widgets, not issues: a widget deep-equal (without `layout`) to the current version's widget of the same id is exempt from schema issues. Issue paths hold array indexes, which move when a widget is removed, so matching old issues to new ones would be fragile.

## Rejected

- Accept any save and mark broken widgets: a new widget over a hidden column would be stored.
- Refuse, but explain in the UI: the dashboard stays stuck until the source is fixed.
