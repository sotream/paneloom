## MODIFIED Requirements

### Requirement: A widget says which column is the problem

When the run of a widget answers `422` `query_rejected` and the answer carries `problem` (`column_missing` or `column_type_changed`) and `column`, the widget SHALL NOT show the general sentence "This query can't be run on the source as it is. Try editing the widget." nor a code line (`E_QUERY_REJECTED`). It SHALL show, in the error state of the shell, a title and a text:

- `column_missing`: title "This column is missing", text `The source has no “<column>” column.`;
- `column_type_changed`: title "This column changed", text `“<column>” is now <received>, not <allowed>.` where `<received>` is the column's type now and `<allowed>` the type the widget needs (the first when several), both written as the replace dialog writes a type: `a number`, `text`, `a yes/no value`, `a date`, `a timestamp` ("“amount” is now text, not a number."; "“paid” is now a yes/no value, not text."). The text is the same for every type of source (designer's decision, #947, which replaces the longer text of #883).

The column name is written with curly quotes. The action SHALL be "Ask AI to fix" (see "Ask AI to fix a broken widget") in place of "Retry". A person who cannot edit the dashboard (a `viewer`, or a person with only `view` access to it) SHALL see the title and the text and no action. Every other `422` `query_rejected`, and every other error, SHALL look as before, with the general sentence, its code and its action.

#### Scenario: A column is missing

- **GIVEN** a widget that sums `delivery_days` and the source no longer has that column
- **WHEN** the widget runs
- **THEN** it shows the title "This column is missing", the text "The source has no “delivery_days” column.", the button "Ask AI to fix", no "Retry" and no code line

#### Scenario: A column changed type

- **GIVEN** a widget that sums `amount` on a CSV source where `amount` is now text
- **WHEN** the widget runs
- **THEN** it shows the title "This column changed" and the text "“amount” is now text, not a number.", and the text is the same for a PostgreSQL source

#### Scenario: Edit widget

- **WHEN** an editor presses "Ask AI to fix" on such a widget
- **THEN** the widget is selected, Ask AI is open with the request in its field, and the inspector does not open ("Ask AI to fix a broken widget")

#### Scenario: A viewer

- **WHEN** a viewer opens a dashboard with such a widget
- **THEN** the widget shows the title and the text and no button

#### Scenario: Another rejection

- **WHEN** a `422` `query_rejected` has no `problem`
- **THEN** the widget shows "This query can't be run on the source as it is. Try editing the widget." with `E_QUERY_REJECTED` and its action, as before

## ADDED Requirements

### Requirement: Ask AI to fix a broken widget

The footer action of an error widget that had "Edit widget" (a missing or changed column, `query_too_expensive`) SHALL be "Ask AI to fix", a `ghost` Button of size `s` with the `sparkles` icon, replacing "Edit widget" everywhere (designer's decision, #947, which replaces item 14 of #883 and the "Edit widget" of "A widget too expensive"). A person who cannot edit the dashboard SHALL NOT see it. Pressing it SHALL select the widget (the scope of Ask AI, as a click on it does), open Ask AI when it is collapsed (the sheet under 1024 px) and put one request in the message field, without sending it, by the type of the error:

- missing column: `The source has no “<column>” column. Use another column.`
- changed column: `The “<column>” column is now text. Use another column.` where "text" is replaced by the column's type now as `<received>` is written in "A widget says which column is the problem" (`a number`, `text`, `a yes/no value`, `a date`, `a timestamp`; "The “paid” column is now a yes/no value. Use another column.")
- too heavy: `This query is too heavy. Use a shorter period.`

The inspector SHALL NOT open and the icons in the widget's header stay. Every other error keeps "Retry" (now the ghost `s` button with `rotate-cw`); "Cancel query" and the buttons of empty widgets do not change. The request is put by the rules of "A request put in the field from a widget" of `chat-panel`.

#### Scenario: Missing column

- **GIVEN** an editor and a widget whose column `amount` is gone
- **WHEN** the person presses "Ask AI to fix"
- **THEN** the widget is selected, Ask AI is open, the field holds "The source has no “amount” column. Use another column.", nothing is sent, and the inspector is closed

#### Scenario: Changed column

- **WHEN** the button is pressed on a widget whose `amount` is now text
- **THEN** the field holds "The “amount” column is now text. Use another column."

#### Scenario: Too heavy

- **WHEN** the button is pressed on a widget refused with `query_too_expensive`
- **THEN** the field holds "This query is too heavy. Use a shorter period."

#### Scenario: Collapsed panel

- **GIVEN** Ask AI is collapsed
- **WHEN** the button is pressed
- **THEN** the panel opens (the sheet under 1024 px) with the request in its field

#### Scenario: A viewer and other errors

- **WHEN** a viewer opens such a dashboard
- **THEN** the widget shows its reason and no button
- **WHEN** a widget fails with `query_timeout`
- **THEN** its button is "Retry", ghost `s` with `rotate-cw`

#### Scenario: Buttons that stay

- **WHEN** a widget shows "Cancel query" or an empty-state button
- **THEN** the button is `secondary`, as before

### Requirement: A widget two rows high hides its error code

A widget whose height is 2 rows or less (`h` of 2 or less, 160 px with the tokens of this design system and `h` 2) SHALL NOT show the error code line (`E_QUERY_TIMEOUT`, `E_QUERY_TOO_EXPENSIVE` and the others) in its error state; it shows the reason and the footer action. A taller widget shows the code as before. The rule is by the widget's height in rows (`h`), not by a pixel value, so it holds whatever the row unit is. A column error has no code line at any height.

#### Scenario: Two rows

- **GIVEN** a KPI card with `h` 2 whose run times out
- **THEN** it shows the reason (at most two lines) and "Retry", and no `E_QUERY_TIMEOUT`

#### Scenario: Taller

- **GIVEN** the same widget with `h` 4
- **THEN** it shows `E_QUERY_TIMEOUT` as before
