## ADDED Requirements

### Requirement: The Query tab lists Choices

The Query tab SHALL show a "Choices" section (it was "Assumptions") with the subtitle "What AI decided and what you set. Check these first.", listing in this order the widget's stored assumptions, its generated direction lines and one row "<field label>: <value>" for every pinned field that the Settings section can set (Title, Sort) and that is not a direction; a pinned direction SHALL be the direction line, not a second row. Each row SHALL have a `ChoiceSource` badge before its "Change" button. The source SHALL be taken from the pinned list: a path in `pinned` is the person's (`you`), including a pin pressed on an unchanged AI value, otherwise the AI's; the AI's assumptions are always the AI's; a direction line follows the pin of `/props/polarity` or of its column's `/props/columns/<field>/polarity`. For a person's choice the badge SHALL read "You" when the person is the caller, otherwise "Set by <label>", and "Set by a person" when the server knows no actor. "Change" SHALL be on every row for editors only: on an assumption it opens the Edit tab with the AI field prefilled, on any other row it opens the Edit tab with the matching Settings field focused. With no row the section SHALL say "Nothing to check here.".

#### Scenario: A mixed widget

- **WHEN** a KPI card has one assumption, an unpinned direction and a pinned title "Won leads"
- **THEN** the rows are the assumption (AI), "Direction unclear: a rise is not marked as good or bad" (AI) and "Title: Won leads" (You), each with its badge and, for an editor, "Change"

#### Scenario: A pinned direction

- **WHEN** `/props/polarity` is pinned and the direction is "Lower is better"
- **THEN** the direction line "Lower is better" has the source "You" and there is no separate "Which change is good" row

#### Scenario: A table with two delta columns

- **WHEN** only the first delta column's polarity is pinned
- **THEN** its line is "You" and the second column's line is "AI"

#### Scenario: Another person's choice, for a viewer

- **WHEN** a viewer opens the Query tab and the title was pinned by a person named Ana
- **THEN** the row's badge reads "Set by Ana" and there is no "Change"

#### Scenario: No known actor

- **WHEN** the pin comes from a version with no recorded actor
- **THEN** the badge reads "Set by a person"

#### Scenario: Change opens the right field

- **WHEN** an editor presses "Change" on "Title: Won leads"
- **THEN** the Edit tab opens with the Title field focused, and on an assumption it opens with the AI field prefilled
