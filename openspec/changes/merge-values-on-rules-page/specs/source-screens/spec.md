## MODIFIED Requirements

### Requirement: The name field shows a refused name

When saving a rule's name is answered `409` `name_taken`, the Value rules list SHALL keep the field open with the typed text and show under it: “<name>” is already a value here. Choose another name, or merge them. “merge them” opens the merge card with that value picked. The line goes when the text changes. The app makes no check of its own.

#### Scenario: Refused

- **GIVEN** rules `email` and `in_app`
- **WHEN** an editor saves “email” as the name of `in_app`
- **THEN** the field stays open with the line, the chart still shows both channels, and “merge them” opens the card of `in_app` and `email`

## ADDED Requirements

### Requirement: Merge with on a value rule

Each active rule SHALL have, for an editor or admin, the action “Merge with…”. It asks for another value of the column (searchable list with row counts), then shows the finding card: both sides' spellings with counts, the field “Name shown on charts” (prefilled with the name of the side with more rows), “Changes <n> dashboard(s).”, `Cancel` and `Merge`. Nothing changes before `Merge`.

#### Scenario: Cancel

- **WHEN** an editor picks `email` for `in_app` and presses `Cancel`
- **THEN** no request that changes a rule is sent

#### Scenario: Merge

- **WHEN** the editor presses `Merge`
- **THEN** the list shows one rule with all the spellings

### Requirement: Undo merge on a value rule

A rule with `canUndo` SHALL have “Undo merge” for an editor or admin; it calls unmerge and the list shows the restored rules, with the row's error line when the call fails.

#### Scenario: Undo merge

- **WHEN** an editor presses “Undo merge”
- **THEN** both earlier rules are listed again
