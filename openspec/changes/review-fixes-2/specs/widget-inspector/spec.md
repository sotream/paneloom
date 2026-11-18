## MODIFIED Requirements

### Requirement: The Edit tab has three sections

The Edit tab SHALL show, top to bottom, "Settings", then "History" (the History section is collapsed to its latest 5 rows, see its requirement). The AI field of an earlier version ("Refine this widget") is not in this tab: a change in words is made in the Ask AI panel. The Direction select SHALL NOT be in the Query tab. The direction line the Query tab shows from `props.polarity` SHALL have a "Change" button for editors that opens the Edit tab with the "Which change is good" field of that line (the column's row for a table) focused; viewers SHALL see the line without the button.

#### Scenario: The order

- **WHEN** an editor opens the Edit tab
- **THEN** "Settings" and "History" appear in that order, so the settings do not move down as the history grows

#### Scenario: Change on the direction line

- **WHEN** an editor presses "Change" on the line "Higher is better" of a KPI card
- **THEN** the Edit tab opens with the "Which change is good" control focused

### Requirement: History with Undo of this widget's latest entry

The "History" section SHALL list this widget's versions, newest first, the latest 5 rows only with a "Show all (N)" button (N is the number of rows; `aria-expanded`, "Show fewer" when open) when there are more, each with its text on the left and "<who> · <when>" on the right ("You · now", "AI · 6 min ago"): `Created from "<request>"` (AI, the generation), `Set "<value>"` (You, a manual field change; the new title for the title), `Pinned "<field label>"` and `Unpinned "<field label>"` (You), `Changed from "<request>"` (AI, a Refine), `Undo: <what it took back>` (You, an undo of a field, for example `Undo: unpinned "Title"`, by the entry before it) or `Undid the AI edit` (You). A run of pin and unpin entries of one field SHALL be one row: an odd run shows its latest toggle, and an even run (the field is back where it was) shows nothing. Its header row SHALL hold a ghost `IconButton` with the `undo-2` icon named `Undo: <text of the latest entry, its first letter in lower case>` (`Undo: unpinned "Title"`). Undo SHALL be enabled when the latest entry is a manual change, a pin toggle or an AI edit and an earlier version holds the widget; it SHALL save the current dashboard (by the ordinary save with `baseVersion`, a conflict handled as for any save) with only this widget replaced by its copy from the version before that entry, value and `pinned` list included, recording an `undo` entry. It SHALL work when another widget changed later and SHALL NOT change any other widget. An undo SHALL NOT be undoable, there SHALL be no redo and no Undo of an older entry, and the button SHALL then be disabled with "Nothing to undo.".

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

## ADDED Requirements

### Requirement: Inspector section titles use the heading style

The section titles of the inspector (Choices, Query details, SQL, Parameters, and Settings and History of the Edit tab) SHALL use the text style `heading` (Geist Medium 16/24), as in the designer's handoff of 18 Nov. The `heading` token is part of the designer's token export, which this change does not edit: this requirement takes effect when that export has landed, and the code change that applies it is kept on a separate branch until then.

#### Scenario: A section title

- **WHEN** the Query tab is open
- **THEN** "Choices", "Query details", "SQL" and "Parameters" are in the `heading` style
