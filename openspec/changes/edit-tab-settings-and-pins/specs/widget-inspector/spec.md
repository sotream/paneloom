## ADDED Requirements

### Requirement: The Edit tab has three sections

The Edit tab SHALL show, top to bottom, "Refine this widget" (the AI field and a submit button labelled "Refine", behaving as the present Edit form), "History" and "Settings". The Direction select SHALL NOT be in the Query tab. The direction line the Query tab shows from `props.polarity` SHALL have a "Change" button for editors that opens the Edit tab with the "Which change is good" field of that line (the column's row for a table) focused and not the AI field; viewers SHALL see the line without the button.

#### Scenario: The order

- **WHEN** an editor opens the Edit tab
- **THEN** "Refine this widget", "History" and "Settings" appear in that order

#### Scenario: Change on the direction line

- **WHEN** an editor presses "Change" on the line "Higher is better" of a KPI card
- **THEN** the Edit tab opens with the "Which change is good" control focused

### Requirement: Settings in the Edit tab

"Settings" SHALL have the subtitle "Apply at once. Edited fields are pinned, so AI won't change them." and the fields of the widget's type, hidden (not disabled) where the type lacks them: **Title** (always; a text field; `/props/title`, for a `Filter` `/props/label`; 1 to 80 characters, applied on blur or Enter; an empty value removes the prop where it is optional and is an error where it is required), **Which change is good** (a `SegmentedControl` of "Higher is better", "Lower is better", "Neutral"; a `KpiCard`: `/props/polarity`; a `DataTable`: one row per `delta` column, `/props/columns/<field>/polarity`), and **Sort** (a `BarChart`: `props.categoryOrder`, "Largest first" (`value_desc`) or "Natural order" (`natural`), pinned as `/props/categoryOrder`; a `DataTable`: the first entry of `query.orderBy` from the aliases of the query, with `props.sort` set in step, pinned as `/query/orderBy` and `/props/sort`; the control follows the design system's `Select` until the designer draws it). Every change SHALL be one save of the dashboard with `baseVersion` and SHALL add the field's paths to `pinned`. A conflict SHALL reload the dashboard and say so; a failure SHALL keep the old value.

#### Scenario: Fields by type

- **WHEN** the Edit tab opens for a `KpiCard`, a `BarChart`, a `DataTable` with a delta column, a `DataTable` without one, a `LineChart` and a `Filter`
- **THEN** the fields shown are: Title and Which change is good; Title and Sort; Title, Which change is good and Sort; Title and Sort; Title; Title

#### Scenario: A manual edit pins

- **WHEN** a person selects "Lower is better" on a KPI card
- **THEN** one save writes `polarity` `lower_is_better` and adds `/props/polarity` to `pinned`, and the pin shows pressed

#### Scenario: Sort on a bar chart

- **WHEN** a person chooses "Natural order" on a `BarChart`
- **THEN** one save sets `props.categoryOrder` to `natural` and pins `/props/categoryOrder`, and `query.orderBy` is unchanged

#### Scenario: Sort on a table

- **WHEN** a person chooses "Total, highest first" on a `DataTable` whose column `total` exists
- **THEN** one save sets `query.orderBy[0]` to `{ by: "total", dir: "desc" }` and `props.sort` to `{ field: "total", direction: "desc" }`, and pins `/query/orderBy` and `/props/sort`

#### Scenario: A title that is not valid

- **WHEN** the Title of a `KpiCard` is emptied
- **THEN** the field shows "Enter a title of 1 to 80 characters." and nothing is saved

### Requirement: A pin toggle after each field label

Each Settings field SHALL have, right after its label, an `IconButton` with `aria-pressed`: pressed (filled pin) when all of the field's paths are pinned, not pressed (outline pin) otherwise. Its tooltip SHALL read "Pinned: AI won't change this" or "Not pinned: AI can change this", and its accessible name SHALL be fixed and include the field ("Pin Which change is good", "Pin Which change is good, <column label>", "Pin Title", "Pin Sort"). Pressing it on an unchanged field SHALL pin the present value; pressing it on a pinned field SHALL remove only the pin and leave the value and every other field unchanged. At 8 pins the toggle SHALL NOT pin and SHALL say "You can pin at most 8 fields on one widget."

#### Scenario: Pin an AI value

- **WHEN** the toggle of "Title" is pressed on an unchanged title
- **THEN** `/props/title` is added to `pinned` in one save and the title is unchanged

#### Scenario: Unpin

- **WHEN** the toggle of a pinned field is pressed
- **THEN** the path leaves `pinned`, the value stays, and the history shows `Unpinned "<field label>"` by "You"

### Requirement: History with Undo of this widget's latest entry

The "History" section SHALL list the latest 20 versions of this widget, newest first, each with its text on the left and "<who> · <when>" on the right ("You · now", "AI · 6 min ago"): `Created from "<request>"` (AI, the generation), `Set "<value>"` (You, a manual field change; the new title for the title), `Pinned "<field label>"` and `Unpinned "<field label>"` (You), `Changed from "<request>"` (AI, a Refine), `Undid "<field label>"` or `Undid the AI edit` (You, an undo). Its header row SHALL hold a ghost `IconButton` with the `undo-2` icon named `Undo: <text of the latest entry>`. Undo SHALL be enabled when the latest entry is a manual change, a pin toggle or an AI edit and an earlier version holds the widget; it SHALL save the current dashboard (by the ordinary save with `baseVersion`, a conflict handled as for any save) with only this widget replaced by its copy from the version before that entry, value and `pinned` list included, recording an `undo` entry. It SHALL work when another widget changed later and SHALL NOT change any other widget. An undo SHALL NOT be undoable, there SHALL be no redo and no Undo of an older entry, and the button SHALL then be disabled with "Nothing to undo.".

#### Scenario: Undo the last manual change

- **WHEN** a person unpins "Which change is good" and presses Undo
- **THEN** the pin is pressed again, the history shows `Undid "Which change is good"` by "You", and the other widgets are untouched

#### Scenario: Another widget changed later

- **WHEN** another widget was saved after this widget's latest entry and Undo is pressed
- **THEN** only this widget goes back; the other widget keeps its newer state

#### Scenario: An undo is not undone

- **WHEN** the latest entry is an undo
- **THEN** Undo is disabled with "Nothing to undo."

#### Scenario: AI entries

- **WHEN** the widget was created by generation and later edited with Refine
- **THEN** the history shows `Changed from "<request>"` (AI) above `Created from "<request>"` (AI), and Undo reverts the Refine, not the creation
