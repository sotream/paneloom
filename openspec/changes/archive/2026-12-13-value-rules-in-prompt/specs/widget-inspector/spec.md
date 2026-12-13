## MODIFIED Requirements

### Requirement: The Query tab lists Choices

The Query tab SHALL show a "Choices" section (it was "Assumptions") with the subtitle "What AI decided and what you set. Check these first.", listing in this order the value-rule rows of the widget (below), the widget's stored assumptions, its generated direction lines and one row "<field label>: <value>" for every pinned field that the Settings section can set (Title, Sort) and that is not a direction; a pinned direction SHALL be the direction line, not a second row. The rows SHALL be one list on `surface-sunken` with `radius-control`, a 1 px `border-default` and a divider between rows, the look of the History list of the Edit tab. Each row SHALL have a `ChoiceSource` badge before its "Change" button. The source SHALL be taken from the pinned list: a path in `pinned` is the person's (`you`), including a pin pressed on an unchanged AI value, otherwise the AI's; the AI's assumptions are always the AI's; a direction line follows the pin of `/props/polarity` or of its column's `/props/columns/<field>/polarity`. For a person's choice the badge SHALL read "You" when the person is the caller, otherwise "Set by <label>", and "Set by a person" when the server knows no actor. "Change" SHALL be on every row for editors only: on an assumption it opens the Edit tab with the AI field prefilled, on any other row it opens the Edit tab with the matching Settings field focused. A value-rule row SHALL exist for every column that the widget's query reads as a dimension or a filter field and that has an active rule of its source (`value-rules`): one row per column, source "You" (or "Set by <label>" as for any person's choice, by the actor of the newest rule of the column), with the text "“<column>”: <n> spellings merged as “<name>”." for one rule (the count is of the spellings it holds) and "“<column>”: <g> groups merged, <n> spellings in all." for two or more. The row has `Undo` for an editor (it removes the column's rules, as Remove in Value rules does, with no confirmation), and for two or more groups also `Show` (opens the Value rules list of the source, scrolled to the column) and `Change` (the same, with the first rule's `Edit name` open). A stored assumption SHALL be hidden (not struck out) from the list when the widget has a `spellings` entry (`widget-assumptions`) for its index whose column is a column of the widget's tables with an active rule of the source: the rule row says it. An assumption with no `spellings` entry, such as every assumption stored before this change, SHALL NOT be hidden or struck out, because the code does not know which column a model's sentence is about; the old line stays below the rule row as it is. Hiding is for the list only: the assumption stays stored, returns when the rule is removed, and is in Copy for AI as before. With no row the section SHALL say "Nothing to check here.".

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

#### Scenario: The look of the list

- **WHEN** the Choices section shows two rows
- **THEN** they are in one box with `surface-sunken` background and `radius-control` corners, with a 1 px `border-default` divider between them, as the History list is

#### Scenario: A merged column

- **GIVEN** a bar chart by `city` and a rule that merges four spellings as `Kyiv`, and the assumption "City names are used as stored" (AI)
- **WHEN** an editor opens the Query tab
- **THEN** the first row is "“city”: 4 spellings merged as “Kyiv”." with the source "You" and `Undo`, and "City names are used as stored" follows it, unchanged and not struck out

#### Scenario: Several groups

- **GIVEN** three rules on `status` that hold 8 spellings in all
- **THEN** the row reads "“status”: 3 groups merged, 8 spellings in all." with `Show`, `Change` and `Undo`

#### Scenario: A column the widget does not read

- **GIVEN** a rule on `city` and a KPI card that reads only `amount`
- **THEN** its Choices has no rule row

#### Scenario: A viewer

- **WHEN** a viewer opens the Query tab of the merged bar chart
- **THEN** the row is shown with no `Undo`, `Show` or `Change`

#### Scenario: A spelling assumption is hidden while a rule is active

- **GIVEN** a bar chart by `city` whose assumptions are "Counts orders per city" and "City names are used as stored", with `spellings` `[{"assumption":1,"column":"city"}]`, and a rule on `city`
- **WHEN** an editor opens the Query tab
- **THEN** the rule row is first, "Counts orders per city" follows, and "City names are used as stored" is not listed

#### Scenario: The rule is removed

- **WHEN** the rule is removed (Undo or Remove)
- **THEN** "City names are used as stored" is listed again

#### Scenario: A spelling assumption of another column

- **GIVEN** the same widget with a rule on `status` only
- **THEN** "City names are used as stored" is listed
