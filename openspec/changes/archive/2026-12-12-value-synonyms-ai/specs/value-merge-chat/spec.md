## MODIFIED Requirements

### Requirement: A finding is a chat message made by code

A finding is an assistant message of the new outcome `propose_merge` (and a pick's result the outcome `merged`; the migration extends the `outcome` check of `dashboard_messages`), made by the backend in code from the variants of the dashboard's source (`value-variants`) and the rules and kept records of `value-rules`; the groups of the finding of this requirement are found by code alone, with no model. A finding of groups that a model suggested is a separate kind (`value-synonyms`, "A suggestion is a finding that a person confirms"), made by the same code after this one found nothing to decide. After a chat turn of an `editor` or an `admin` who can edit the dashboard has ended with the outcome `changes` or `message` (never after `clarify`, `propose_remove` or a failed turn), the server SHALL look at the text columns that the dashboard's widgets read as a dimension or a filter field, in widget order, and SHALL store at most one finding for the first such column that has a group that is not decided: a group of `variants` of the column, none of whose raw values is held by a rule or by a kept record of the same group. The read is the cached one of `value-variants`; a source that cannot be read, a column with no group, and a viewer produce no finding and no error. A group is decided when all its listed values are held by one rule or by a `kept` record; a group with a value not held (a new spelling) comes back, see "A new spelling of a merged value". The text of the message SHALL be “In “<column>” I found <n> spellings of one value. Merge them?” for one group (<n> its values), and “In “<column>” I found <g> groups of spellings of one value. Merge them?” for more. The stored `detail` holds the table, the column, the groups (`name`, `values` with their rows, the share data below, a status `pending`, `merged` or `kept`) and the denominator `rows` of the variants. The finding and its picks are not part of the conversation that the model receives (see "The model never sees a finding").

#### Scenario: A finding after a turn

- **GIVEN** a bar chart of orders by `city` and the dirty cities source, and an editor whose request "sort by revenue" ended as `changes`
- **WHEN** the turn is stored
- **THEN** a second assistant message of outcome `propose_merge` follows with “In “city” I found 4 spellings of one value. Merge them?” and one group named `Kyiv`

#### Scenario: Nothing to find

- **WHEN** the same turn is run for a viewer, for a dashboard that reads no text column with a group, or for a source whose variants read fails
- **THEN** no finding is stored and the turn's answer is the same as without this feature

#### Scenario: Decided groups

- **GIVEN** the `Kyiv` group is held by a rule, and `status` has a group held by a `kept` record
- **THEN** neither is a finding

#### Scenario: A clarifying question

- **WHEN** the turn's outcome is `clarify`
- **THEN** no finding is stored after it, so that the options of the question stay under the latest answer

#### Scenario: Code findings come first

- **GIVEN** a `city` column with an undecided group of case and space spellings and, as well, a synonym that a model could suggest
- **WHEN** the turn is stored
- **THEN** the finding is the code's group, and no model request for synonyms is sent in that turn

## ADDED Requirements

### Requirement: A suggestion is a finding that a person confirms

A group of values that a model suggested to be the same (`value-synonyms`, "The request for spelling synonyms") SHALL reach the person only as a finding of the outcome `propose_merge` made by the code, with the same card, the same buttons (`Merge`, `Edit name`, `Keep separate`, and `Add to “<name>”` when the group holds a rule's name) and the same pick route as the groups of code: a pick creates a rule, a version of reason `merge` (Version N and Undo), Activity and a composed answer, exactly as "A pick is applied by code and the answer is composed from the result", and nothing is created before a pick. The stored `detail` of such a finding SHALL carry `origin: "ai"` and the group; the group's `values` are the raw spellings of the column (every raw spelling of each suggested member, found by the code's variant key from the read of `value-synonyms`, so a suggested `Kyiv` brings `kyiv` and `Kyiv ` with it), never a string that the model wrote and the column does not hold. The suggested name SHALL be chosen by the code as for any group (the value with the most rows, the clean spelling first), never taken from the model's answer, and the name can be changed with `Edit name`. The card SHALL carry the note line “Suggested by AI. These may be the same place.” (for review by the designer) in place of the line about an invisible difference, so that a person can tell a judgement from a mechanical match.

A suggestion SHALL be one group per finding, never a set: it SHALL NOT be offered with `Merge all N`, `Review each`, `Review top 5` or `Merge the rest`, and a suggested group SHALL NOT be counted in the summary card of "Findings of many groups", because a bulk accept of a judgement is not honest at any size (the designer's reason, #1017). When a turn ends and several suggested groups are undecided, the one with the most rows SHALL be the finding; the next comes after the turn that follows its pick. The finding SHALL be made only by the turn rules of "A finding is a chat message made by code" (an `editor` or `admin` who can edit the dashboard, after `changes` or `message`, for a column that the dashboard's widgets read) and only when the code found no group to decide in that turn. A rule made from a suggestion SHALL be an ordinary rule (`value-rules`): the Choices line, the marker, Remove and Undo are those of any rule, and the Activity text SHALL add “(suggested by AI)”. The model SHALL NOT see the finding or the pick (`The model never sees a finding`).

#### Scenario: A suggestion becomes a card

- **GIVEN** the cached suggestion `Kyiv`, `Kiev`, `Київ` for `orders.city` and a bar chart by `city`
- **WHEN** an editor's turn ends as `changes` and the code found no group to decide
- **THEN** one finding follows with “In “city” I found 3 spellings of one value. Merge them?”, the header “3 spellings → “Kyiv””, the note “Suggested by AI. These may be the same place.”, and `Keep separate`, `Edit name`, `Merge`

#### Scenario: Nothing is merged before a pick

- **WHEN** the suggestion is shown and the person does nothing
- **THEN** no rule, no version and no change of any query exists, and the widgets still show three bars

#### Scenario: A pick makes an ordinary rule

- **WHEN** the person presses `Merge`
- **THEN** a rule of the three spellings and the name `Kyiv` exists, Choices shows ““city”: 3 spellings merged as “Kyiv”.” with the source “You”, and the Activity text ends with “(suggested by AI)”

#### Scenario: Keep separate is remembered

- **WHEN** the person presses `Keep separate`
- **THEN** a `kept` record of the group exists and the same suggestion is not made again, even when the model suggests it on a later call

#### Scenario: One at a time

- **GIVEN** three suggested groups
- **THEN** the finding holds the group with the most rows, with no `Merge all 3` and no `Review each`, and the second group is offered after the turn that follows a pick

#### Scenario: A name the column does not hold

- **GIVEN** a model answer whose member is `Kyiv, Ukraine` and the column holds no such value
- **THEN** that member is dropped; a group left with fewer than two members is no finding

#### Scenario: A viewer

- **WHEN** a viewer's turn ends
- **THEN** no suggestion is shown and no request is sent
