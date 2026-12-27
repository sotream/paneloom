## MODIFIED Requirements

### Requirement: The finding cards and their buttons

The panel SHALL draw a message of outcome `propose_merge` with `FindingCard` and one actions row per card or set, as in "The layout of a finding's actions". Every open finding (`value-merge-chat`, "A finding stays open until its groups are decided") SHALL show its buttons, wherever it is, while no turn runs and only for a person who can edit. A finding that is not open keeps its cards and result lines and has no buttons.

#### Scenario: Button order

- **WHEN** a finding of one group is open
- **THEN** the row shows `Keep separate` and `Edit name` as ghost buttons on the left and `Merge` as a secondary button at the right end

#### Scenario: An older finding

- **WHEN** the person sends another message
- **THEN** the finding keeps its card and its buttons, until a newer finding of the same groups is shown

#### Scenario: A viewer

- **WHEN** a viewer opens the conversation
- **THEN** the cards show and no button does

## ADDED Requirements

### Requirement: The layout of a finding's actions

The actions row SHALL be aligned to the right of the panel: `Keep separate`, `Edit name`, `Review each`, `Review top 5` on the left (`ghost`), the main action last (`Merge`, `Merge all <N>`, `Merge the rest`, `Add to “<name>”`; `secondary`), all size `s`. `Edit name` opens the name field inside the card. A pick in flight disables the row; a `409` `finding_decided` shows the other pick's result. A new finding is announced as any new answer.

#### Scenario: A pick on an old card

- **GIVEN** an open finding with later messages below it
- **WHEN** the editor presses `Merge`
- **THEN** the card is marked merged where it is, and the pick and its answer are added at the end

### Requirement: The result of a pick

A result (outcome `merged`) SHALL be drawn as a person's message (the pick), then the answer with an inert change row “<column> · <n> spellings — merged” and the actions line “Version N” with Undo, as for any change.

#### Scenario: A merge

- **WHEN** the editor presses `Merge`
- **THEN** the pick, the answer, the change row and “Version N” with Undo follow

### Requirement: Groups merged in another dashboard fold into one line

The groups of a finding that are `merged` with `elsewhere: true` SHALL show together as one quiet line, "Merged in another dashboard.", in place of their cards and buttons. The other groups are unchanged.

#### Scenario: The only group

- **GIVEN** the finding's one group was merged in another dashboard
- **THEN** the finding shows its question and "Merged in another dashboard.", with no card and no button
