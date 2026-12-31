# leave-out-chat Specification

## Purpose
TBD - created by archiving change add-leave-out-rows. Update Purpose after archive.

## Requirements

### Requirement: A row finding is made by code after a turn

After a chat turn that may make a finding (`value-merge-chat`) the server SHALL first store at most one assistant message of outcome `propose_rows` for the first unusual-row finding (`unusual-rows`, over the whole table) on a column the dashboard's widgets read that has no row rule. Only when it stored none SHALL it look for a spelling finding. It SHALL NOT be repeated while the latest one of the dashboard is undecided for the same finding. A failed or slow read makes none.

#### Scenario: Future tickets

- **WHEN** an editor's turn ends as `changes` and 3 tickets are after today
- **THEN** a message "3 tickets are dated 5–7 Jan 2027. Exclude them?" follows

#### Scenario: A viewer

- **WHEN** the turn is a viewer's
- **THEN** no finding is stored

#### Scenario: Rows before spellings

- **GIVEN** 3 future tickets and a column with undecided spellings, both read by the widgets
- **WHEN** an editor's turn ends as `changes`
- **THEN** the finding stored is the question about the 3 tickets, and no spelling card is stored in that turn

#### Scenario: The next turn

- **GIVEN** the question about the tickets is stored, decided or not, and there are no other unusual rows
- **WHEN** the next turn ends as `changes` or `message`
- **THEN** the spelling finding is stored

### Requirement: The words of a row finding

The text SHALL be "<n> <noun> are dated <first>–<last>. Exclude them?" (one date when they are equal) or "<n> <noun> have <column> of <value>. Exclude them?", singular for 1 ("is", "has", "Exclude it?"). It SHALL state the fact and never call the rows errors.

#### Scenario: Nines

- **WHEN** 4 tickets hold 99999 in `first_response_minutes`
- **THEN** the text reads "4 tickets have first response minutes of 99,999. Exclude them?"

### Requirement: Show rows

`GET /api/v1/dashboards/:id/chat/rows/:messageId` SHALL answer, to a caller who can edit the dashboard and use the source, the total number of rows of the finding and at most 20 of them: the finding's column first, then up to 7 more in the order of the file, never a hidden one, values as stored. It SHALL store nothing and send nothing to a model.

#### Scenario: Three rows

- **WHEN** an editor presses `Show rows`
- **THEN** a dialog shows the 3 tickets

### Requirement: Keep and Exclude

`POST /api/v1/dashboards/:id/chat/rows` `{ messageId, action: "keep" | "leave_out" }` SHALL store the rule, the pick as a user message and an answer of outcome `rows_decided` composed by code, in one transaction. A second pick for the same finding is `409` `finding_decided`; a caller who cannot edit is `403`. No model is called.

#### Scenario: Exclude

- **WHEN** an editor presses `Exclude`
- **THEN** the user message reads "Exclude", the answer reads "Excluded 3 tickets dated after today.", a rule and a new version exist, and widgets run without the rows

#### Scenario: Keep

- **WHEN** an editor presses `Keep`
- **THEN** the answer reads "Kept 3 tickets dated after today.", no version is made, and the question is not asked again

### Requirement: Undo of an exclusion

The version of a `leave_out` pick SHALL have the reason `merge` and leave the document unchanged. Its Undo (`revert` with `undoTurn`) SHALL delete the row rules that version made, in the same transaction, and write the Activity row. A restore of another version SHALL NOT change rules.

#### Scenario: Undo

- **WHEN** the editor presses Undo on the answer
- **THEN** the rule is gone, the rows count again and the finding can be made again

### Requirement: The model never sees a row finding

Messages of outcome `propose_rows` and `rows_decided` and the person's picks SHALL NOT be part of the conversation sent to a model. When the column is hidden later, the stored message SHALL be served without its values and dates.

#### Scenario: History for the model

- **WHEN** the next request is sent
- **THEN** it holds none of the finding or the pick

### Requirement: A finding carries what its card says

An open row finding SHALL carry, read at the time: the rows it covers, the rows of the table, and `others`, the number of other dashboards of the source whose current version reads that table, those the caller cannot open included, none named. For a value it also says whether the widgets average or sum the column.

#### Scenario: One other dashboard

- **GIVEN** two dashboards of the source that read `tickets`
- **THEN** a finding in one carries `others: 1`

### Requirement: The change line of an exclusion

Under the answer of an exclusion the panel SHALL show the change line “<column> · <n> <noun>” with “excluded”. The stored answer carries the number of rows for it. `Keep` has no such line.

#### Scenario: Excluded

- **WHEN** 3 tickets are excluded on `created_at`
- **THEN** the line reads “created_at · 3 tickets” — “excluded”
