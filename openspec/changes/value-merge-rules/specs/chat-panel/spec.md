## MODIFIED Requirements

### Requirement: A removal proposal

The rows of a removal proposal SHALL be change rows with no action word. Only under the latest answer, for a person who can edit, the panel SHALL show one `Button` of size `s`, secondary (no red), "Remove N widgets" ("Remove 1 widget" for one), in a row aligned to the right of the panel (the main action last, as in the app's dialogs); the options of "Clarify" stay on the left. An older proposal SHALL keep its rows with no button and no mark. There SHALL be no Dismiss. A removal proposal SHALL have no sentence that repeats the request ("You asked to remove the …") and no other text of the answer: only its rows and the button, whether a widget was selected or not. The answer's stored `text` is kept for the history and is not shown.

#### Scenario: The latest proposal

- **WHEN** the latest answer proposes removing two widgets
- **THEN** its rows have no action word and under them a secondary `s` button "Remove 2 widgets" is shown at the right edge of the panel, and there is no Dismiss

#### Scenario: An older proposal

- **WHEN** the person sends another message after a proposal
- **THEN** the proposal keeps its rows, with no button and no mark

#### Scenario: No repeated request

- **WHEN** a removal proposal is shown, from a message with a widget selected and from one with none
- **THEN** the panel shows only the rows and the button, and no sentence that repeats the request


## ADDED Requirements

### Requirement: The finding cards and their buttons

The panel SHALL draw a message of outcome `propose_merge` with `FindingCard` (design system; texts and numbers of `value-merge-chat`) and one actions row per card or set, aligned to the right of the panel: the dismissive and secondary actions on the left of the row (`Keep separate`, `Edit name`, `Review each`, `Review top 5`, in the `ghost` variant), the main action last, at the right (`Merge`, `Merge all <N>`, `Merge the rest`, `Add to “<name>”`, in the `secondary` (bordered) variant), all `Button` of size `s`. The buttons SHALL show only on the latest finding while no turn runs and only for a person who can edit; an older finding keeps its cards and its result lines and has no buttons. A result (the outcome `merged`) SHALL be drawn as a person's message (the pick), then the answer with a change row “<column> · <n> spellings — merged” (a change row of `chat-panel`, with no widget behind it, so it is inert), and the actions line “Version N” with Undo, as for any change. The pick `Edit name` SHALL open the name field inside the card (no dialog). A pick in flight SHALL disable the row; a `409` `finding_decided` SHALL show the result of the other pick. The panel SHALL announce a new finding as any new answer.

#### Scenario: Button order

- **WHEN** a finding of one group is the latest message
- **THEN** the row shows `Keep separate` and `Edit name` as ghost buttons on the left and `Merge` as a secondary button at the right end

#### Scenario: An older finding

- **WHEN** the person sends another message
- **THEN** the finding keeps its card with no buttons

#### Scenario: A viewer

- **WHEN** a viewer opens the conversation
- **THEN** the cards show and no button does

### Requirement: Space above the composer

The Ask AI panel SHALL keep 16 px (`space-4`) between the last card or button row of the conversation and the divider above the message box, fixed in the `ChatPanel` component (the conversation list's bottom padding), so that a finding card or a row of buttons never touches the divider; it SHALL NOT add space when the list is empty, and SHALL NOT change the anchoring of "The conversation sits at the composer".

#### Scenario: A row of buttons last

- **WHEN** the last element of the conversation is a row of buttons
- **THEN** its bottom edge is 16 px above the composer divider

#### Scenario: The empty panel

- **WHEN** the panel has no message
- **THEN** the empty panel is unchanged
