## ADDED Requirements

### Requirement: Filter note in the header

`WidgetShell` SHALL accept `filterNote` `{ text, reasons }`. When given, the header SHALL show `text` ("Not filtered by Stage") right after the period, separated by "· ", in the period's style (`axis`, `text-subtle`), on one line cut with an ellipsis; without a period it SHALL show the note alone. The note SHALL be focusable (one tab stop) and SHALL show a `Tooltip` with every reason on its own line on hover and on keyboard focus; the reasons SHALL also be its accessible description. The shell SHALL NOT dim the widget, change its body or add an action for it.

#### Scenario: A note after the period

- **WHEN** a shell has the period "Last 90 days" and the note "Not filtered by Stage"
- **THEN** the header reads "Last 90 days · Not filtered by Stage" and the body is unchanged

#### Scenario: The reasons

- **WHEN** the note is hovered or focused with the keyboard
- **THEN** a tooltip lists the reasons, one per line

#### Scenario: No note

- **WHEN** `filterNote` is not given
- **THEN** the header is as before
