## MODIFIED Requirements

### Requirement: A pick is applied by code and the answer is composed from the result

A pick SHALL be sent as `POST /api/v1/dashboards/:id/chat/finding` `{ messageId, action, groups?, names? }` (`action`: `merge`, `keep`, `add`; `groups` default all pending; no other key). A viewer or non-editor of the dashboard is `403`; a message that is not a `propose_merge` is `400`; a decided group is `409` `finding_decided`. The server SHALL store the button's label as a user message, create rules and records and then the answer (`merged`). The model SHALL NOT be called.

#### Scenario: Merge

- **WHEN** the editor presses `Merge` on the card of the dirty cities
- **THEN** a user message “Merge” and the answer “Merged 4 spellings of “city” as “Kyiv”.” follow, with the change row “city · 4 spellings”, action “merged”, “Version 7” and Undo, and the widget on `city`, when run, shows one `Kyiv`

#### Scenario: Merge all

- **WHEN** the editor presses `Merge all 3` of a finding with three groups
- **THEN** one version and three rules are stored, and the text reads “Merged 3 groups in “status”, 8 spellings in all.”

#### Scenario: Undo

- **WHEN** the editor presses Undo on that message
- **THEN** the request is `{ toVersion: 6, undoTurn: true }`, the rule is gone, the line reads “Version 7 · Undone”, and the finding can be made again

#### Scenario: Keep separate

- **WHEN** the editor presses `Keep separate`
- **THEN** a `kept` record is stored, no version is stored, and the same group is not offered again

#### Scenario: A decided group

- **WHEN** a pick names a group that is already merged
- **THEN** the answer is `409` `finding_decided` and nothing is stored

#### Scenario: Another person merged meanwhile

- **GIVEN** the same finding is open for two editors
- **WHEN** the second presses `Merge` after the first has
- **THEN** the answer is `409` `finding_decided` and the panel shows the result line of the first

## ADDED Requirements

### Requirement: A pick is one transaction with a version

A pick SHALL check every group against the stored detail and, in one transaction with the audit rows, create the rules and a dashboard version of reason `merge` (the document as it is, the actor the caller). `keep` stores kept records and no version. `PATCH` and `DELETE` of a rule make no version.

#### Scenario: Nothing half done

- **WHEN** a limit refuses one rule of a bulk pick
- **THEN** no rule, version or message is stored

### Requirement: The answer to a pick

The code SHALL compose the answer from what was stored: “Merged <n> spellings of “<column>” as “<name>”.”, “Merged <g> groups in “<column>”, <n> spellings in all.”, “Added <k> spelling(s) to “<name>”.” or “Kept <g> groups in “<column>” separate.”; nothing the model wrote. A merge or add SHALL have one change row: a 16 px icon, “<column> · <n> spellings” or “<column> · <g> groups”, then the action word “merged” or “added”, with no dash.

#### Scenario: Merge all five

- **WHEN** the editor presses `Merge all 5` on `plan`, 10 spellings
- **THEN** the answer is “Merged 5 groups in “plan”, 10 spellings in all.” with one row “plan · 5 groups” and the word “merged”

#### Scenario: A stored older row

- **GIVEN** a stored answer with the row “plan · 5 groups — merged”
- **THEN** it is shown in the same form, with no dash

### Requirement: The finding after a pick of several groups

Groups decided together by one pick (`Merge all <N>`, `Merge the rest`, or `Keep separate` of two or more) SHALL leave no line on the finding, which keeps its question and the lines of groups decided one at a time. A group decided by its own pick (a card, `Review each`) SHALL keep its line.

#### Scenario: Merge all

- **WHEN** `Merge all 5` is pressed and the page is reloaded
- **THEN** the finding message shows only its question

#### Scenario: Review then the rest

- **GIVEN** five groups merged one by one in `Review top 5`
- **WHEN** `Merge the rest` is pressed
- **THEN** the five lines stay and no line is added for the rest

### Requirement: Undo of a merge in the chat

Undo of the latest change, when it is a `merge` version, SHALL be the usual `revert` with `undoTurn` to the version before it; in the same transaction the server SHALL delete the rules and kept records that version created, take back what it added to a rule, and write the audit row “Value rule undone …”. The chat shows “Version N · Undone”.

#### Scenario: Undone

- **WHEN** Undo is pressed on the answer of a merge
- **THEN** the rule is gone and the finding can be made again
