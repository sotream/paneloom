## MODIFIED Requirements

### Requirement: The Query tab lists Choices

The Query tab SHALL show a "Choices" section with the subtitle "What AI decided and what you set. Check these first.", listing the widget's value-rule rows, stored assumptions, direction lines, and one row "<field label>: <value>" per pinned Settings field (Title, Sort) that is not a direction. A pinned direction SHALL be the direction line only. Rows SHALL be one list on `surface-sunken`, `radius-control`, no border, 1 px `border-default` dividers. With no row: "Nothing to check here.".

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
- **THEN** they are in one box with `surface-sunken` background, `radius-control` corners and no border, with a 1 px `border-default` divider between them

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
