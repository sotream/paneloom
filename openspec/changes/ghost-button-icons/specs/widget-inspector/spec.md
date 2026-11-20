## MODIFIED Requirements

### Requirement: History with Undo of this widget's latest entry

The "History" section SHALL list this widget's versions, newest first, the latest 5 rows only with a ghost "Show all (N)" button with the `chevron-down` icon (N is the number of rows; `aria-expanded`, "Show fewer" when open) when there are more, each with its text on the left and "<who> · <when>" on the right ("You · now", "AI · 6 min ago"): `Created from "<request>"` (AI, the generation), `Set "<value>"` (You, a manual field change; the new title for the title), `Pinned "<field label>"` and `Unpinned "<field label>"` (You), `Changed from "<request>"` (AI, a Refine), `Undo: <what it took back>` (You, an undo of a field, for example `Undo: unpinned "Title"`, by the entry before it) or `Undid the AI edit` (You). A run of pin and unpin entries of one field SHALL be one row: an odd run shows its latest toggle, and an even run (the field is back where it was) shows nothing. Its header row SHALL hold a ghost `IconButton` with the `undo-2` icon named `Undo: <text of the latest entry, its first letter in lower case>` (`Undo: unpinned "Title"`). Undo SHALL be enabled when the latest entry is a manual change, a pin toggle or an AI edit and an earlier version holds the widget; it SHALL save the current dashboard (by the ordinary save with `baseVersion`, a conflict handled as for any save) with only this widget replaced by its copy from the version before that entry, value and `pinned` list included, recording an `undo` entry. It SHALL work when another widget changed later and SHALL NOT change any other widget. An undo SHALL NOT be undoable, there SHALL be no redo and no Undo of an older entry, and the button SHALL then be disabled with "Nothing to undo.".

#### Scenario: Undo the last manual change

- **WHEN** a person unpins "Which change is good" and presses Undo
- **THEN** the pin is pressed again, the history shows `Undo: unpinned "Which change is good"` by "You", and the other widgets are untouched

#### Scenario: Another widget changed later

- **WHEN** another widget was saved after this widget's latest entry and Undo is pressed
- **THEN** only this widget goes back; the other widget keeps its newer state

#### Scenario: An undo is not undone

- **WHEN** the latest entry is an undo
- **THEN** Undo is disabled with "Nothing to undo."

#### Scenario: AI entries

- **WHEN** the widget was created by generation and later edited with Refine
- **THEN** the history shows `Changed from "<request>"` (AI) above `Created from "<request>"` (AI), and Undo reverts the Refine, not the creation

#### Scenario: A long history

- **GIVEN** a widget with 8 history rows
- **THEN** 5 show with "Show all (8)", pressing it shows all 8 with "Show fewer", and Undo is unchanged

#### Scenario: Show all has a chevron

- **WHEN** the History section has more than 5 rows
- **THEN** its "Show all (N)" button (and "Show fewer" once open) is a ghost `s` Button with `ChevronDownIcon`

## ADDED Requirements

### Requirement: The ghost buttons of the Query tab have icons

In the Query tab, the "Change" button of a choice row SHALL have the `pencil` icon (`PencilIcon`), and the "Cancel" button of a running export SHALL have the `x` icon (`CloseIcon`); both stay ghost `s` Buttons with the same labels, accessible names and actions.

#### Scenario: Change and Cancel

- **WHEN** an editor sees a choice row, and an export is running
- **THEN** "Change" is a ghost `s` Button with a pencil icon (its accessible name is still "Change: <row text>"), and "Cancel" is a ghost `s` Button with an x icon
