## MODIFIED Requirements

### Requirement: The Query tab lists Choices

The Query tab SHALL show a "Choices" section with the subtitle "What AI decided and what you set. Check these first.", listing in order the widget's value-rule rows, stored assumptions, generated direction lines, and one row "<field label>: <value>" per pinned Settings field (Title, Sort) that is not a direction. A pinned direction SHALL be the direction line only. The rows SHALL be one list on `surface-sunken`, `radius-control`, 1 px `border-default`, dividers between. With no row: "Nothing to check here.".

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

- **GIVEN** a bar chart by `city`, a rule that merges four spellings as `Kyiv`, and the assumption "City names are used as stored" (AI)
- **WHEN** an editor opens the Query tab
- **THEN** the first row is "“city”: 4 spellings merged as “Kyiv”." with the source "You", `Change` and `Undo`, and "City names are used as stored" follows it, unchanged

#### Scenario: Several groups

- **GIVEN** three rules on `status` that hold 8 spellings in all, none renamed
- **THEN** an editor sees "“status”: 3 groups merged, 8 spellings in all." with `Change` and `Undo` on a second row, and no `Show`

#### Scenario: A column the widget does not read

- **GIVEN** a rule on `city` and a KPI card that reads only `amount`
- **THEN** its Choices has no rule row

#### Scenario: A viewer

- **WHEN** a viewer opens the Query tab of the merged bar chart
- **THEN** the row has `Show` and no `Change` or `Undo`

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

## ADDED Requirements

### Requirement: Who made a Choices row

Each Choices row SHALL have a `ChoiceSource` badge. The source SHALL come from the pinned list: a path in `pinned` is the person's, including a pin on an unchanged AI value, otherwise the AI's; assumptions are always the AI's; a direction line follows the pin of `/props/polarity` or `/props/columns/<field>/polarity`. A person's badge SHALL read "You" for the caller, otherwise "Set by <label>", and "Set by a person" with no known actor.

#### Scenario: A pin of another person

- **WHEN** a row was pinned by Ana and another person opens the tab
- **THEN** its badge reads "Set by Ana"

### Requirement: Change on a Choices row

On a row that is not a value-rule row, "Change" SHALL be shown to editors only: on an assumption it opens the Edit tab with the AI field prefilled, on any other it opens the Edit tab with the matching Settings field focused.

#### Scenario: A viewer has no Change

- **WHEN** a viewer opens the tab of a widget with one assumption
- **THEN** the row has no button

### Requirement: A value-rule row of Choices

There SHALL be one value-rule row per column that the widget reads as a dimension or filter field and that has an active rule, sourced from the newest rule's actor ("You" or "Set by <label>"). Text: one rule, "“<column>”: <n> spellings merged as “<name>”."; more, "“<column>”: <g> groups merged, <n> spellings in all."; more with r renamed rules (`renamed` of the rules list), "“<column>”: <g> groups merged, <r> renamed".

#### Scenario: A renamed group

- **GIVEN** six rules on `channel`, one of them renamed
- **THEN** the row reads "“channel”: 6 groups merged, 1 renamed"

#### Scenario: One renamed rule

- **GIVEN** one rule on `channel` renamed to `in app`
- **THEN** the row reads "“channel”: 2 spellings merged as “in app”."

### Requirement: The actions of a value-rule row

A value-rule row's buttons SHALL be on a second row under its text and badge. An editor sees `Change` and `Undo`; a viewer sees only `Show`. `Show` opens the source's Value rules list scrolled to the column. `Change` does the same and, with exactly one rule, opens its name field focused; with more, no field is open. `Undo` opens the confirm dialog of "Removing rules asks first".

#### Scenario: Change with one group

- **WHEN** an editor presses `Change` on a row of one rule
- **THEN** the Value rules list opens with that rule's name field open and focused

#### Scenario: Change with five groups

- **WHEN** an editor presses `Change` on a row of five rules
- **THEN** the list opens at the column with no field open

#### Scenario: A narrow panel

- **WHEN** the panel is at its narrowest
- **THEN** the text wraps by words over the full row width and no button is cut

### Requirement: A spelling assumption is hidden while a rule is active

A stored assumption SHALL be left out of the list (not struck out) when the widget has a `spellings` entry (`widget-assumptions`) for its index whose column, in one of the widget's tables, has an active rule. An assumption with no entry SHALL NOT be hidden. Hiding is for the list only: the assumption stays stored, returns when the rule is removed, and stays in Copy for AI.

#### Scenario: Hidden and back

- **GIVEN** an assumption with a `spellings` entry for `city` and a rule on `city`
- **WHEN** the rule is removed
- **THEN** the assumption, hidden until then, is listed again
