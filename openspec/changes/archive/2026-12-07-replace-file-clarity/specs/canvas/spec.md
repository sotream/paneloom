## ADDED Requirements

### Requirement: A widget says which column is the problem

When the run of a widget answers `422` `query_rejected` and the answer carries `problem` (`column_missing` or `column_type_changed`) and `column`, the widget SHALL NOT show the general sentence "This query can't be run on the source as it is. Try editing the widget." nor a code line (`E_QUERY_REJECTED`). It SHALL show, in the error state of the shell, a title and a text:

- `column_missing`: title "This column is missing", text `The source has no “<column>” column.`;
- `column_type_changed`: title "This column changed", text `“<column>” is <received> in the new file. This widget needs <allowed>.` where `<received>` is the column's type now and `<allowed>` the type the widget needs (the first when several), both written as the replace dialog writes a type (designer's answer of 7 Dec, #883): `a number`, `text`, `a yes/no value`, `a date`, `a timestamp` ("“paid” is a yes/no value in the new file. This widget needs text."). "in the new file" SHALL read "in the source" when the widget's source is not a CSV source.

The column name is written with curly quotes. The action SHALL be "Edit widget" in place of "Retry": it opens the Edit panel of the inspector for that widget, as the Edit button of the widget does. A person who cannot edit the dashboard (a `viewer`, or a person with only `view` access to it) SHALL see the title and the text and no action. Every other `422` `query_rejected`, and every other error, SHALL look as before, with the general sentence, its code and its action.

#### Scenario: A column is missing

- **GIVEN** a widget that sums `delivery_days` and the source no longer has that column
- **WHEN** the widget runs
- **THEN** it shows the title "This column is missing", the text "The source has no “delivery_days” column.", the button "Edit widget", no "Retry" and no code line

#### Scenario: A column changed type

- **GIVEN** a widget that sums `amount` on a CSV source where `amount` is now text
- **WHEN** the widget runs
- **THEN** it shows the title "This column changed" and the text "“amount” is text in the new file. This widget needs a number.", and for a PostgreSQL source the text says "in the source"

#### Scenario: Edit widget

- **WHEN** an editor presses "Edit widget" on such a widget
- **THEN** the inspector opens on Edit for that widget and the widget is selected, as after a click on its Edit button

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard with such a widget
- **THEN** the widget shows the title and the text and no button

#### Scenario: Another rejection

- **WHEN** a `422` `query_rejected` has no `problem`
- **THEN** the widget shows "This query can't be run on the source as it is. Try editing the widget." with `E_QUERY_REJECTED` and its action, as before

### Requirement: A link can open a dashboard at a widget

The address `#/dashboards/<id>?widget=<widgetId>` SHALL open the dashboard as `#/dashboards/<id>` does and, once the canvas shows it, scroll to that widget (`block: "nearest"`; no smooth scroll under reduced motion) and hold its `peek` for about 1 s, exactly as a click on a change row does (`chat-panel`, "A click on a row scrolls to its widget"): it SHALL NOT select the widget. A `widget` that is not on the dashboard SHALL be ignored (the dashboard opens at its top). The `widget` part SHALL be dropped from the address after the scroll, so that Back and a reload do not scroll again.

#### Scenario: A link scrolls and peeks

- **GIVEN** the widget "Revenue by category" is below the visible canvas
- **WHEN** the address `#/dashboards/<id>?widget=<widgetId>` is opened
- **THEN** the canvas scrolls to the widget, it shows the peek for about 1 s, it is not selected, and the address reads `#/dashboards/<id>`

#### Scenario: A widget that is gone

- **WHEN** the `widget` of the address is not a widget of the dashboard
- **THEN** the dashboard opens at its top, nothing peeks and no error shows
