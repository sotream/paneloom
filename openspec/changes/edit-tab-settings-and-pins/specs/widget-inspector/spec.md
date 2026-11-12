## ADDED Requirements

### Requirement: Settings in the Edit tab

The Edit tab SHALL show a "Settings" section above the AI field, with the subtitle "Apply at once. Edited fields are pinned, so AI won't change them." and the fields of the widget's type, hidden (not disabled) where the type lacks them: **Title** (always; `/props/title`, for a `Filter` `/props/label`; 1 to 80 characters, applied on blur or Enter; an empty value removes the prop where it is optional and is an error where it is required), **Which change is good** (a `KpiCard`: `/props/polarity`; a `DataTable`: one row per `delta` column, `/props/columns/<field>/polarity`; "Higher is better", "Lower is better", "Neutral"), and **Sort** (a `BarChart` and a `DataTable`: the first entry of `query.orderBy` from the aliases of the query, "highest first" / "lowest first" for a measure and "ascending" / "descending" for a dimension, plus "Not sorted"; for a `DataTable` `props.sort` is set in step). Every change SHALL be one save of the dashboard with `baseVersion` and SHALL add the field's paths to `pinned`. A conflict SHALL reload the dashboard and say so; a failure SHALL keep the old value. The Query tab SHALL NOT have the Direction control any more and SHALL keep the generated direction line.

#### Scenario: Fields by type

- **WHEN** the Edit tab opens for a `KpiCard`, a `BarChart`, a `DataTable` with a delta column, a `DataTable` without one, a `LineChart` and a `Filter`
- **THEN** the fields shown are: Title and Which change is good; Title and Sort; Title, Which change is good and Sort; Title and Sort; Title; Title

#### Scenario: A manual edit pins

- **WHEN** a person changes a KPI card's direction to "Lower is better"
- **THEN** one save writes `polarity` `lower_is_better` and adds `/props/polarity` to `pinned`, and the pin shows pressed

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
- **THEN** the path leaves `pinned`, the value stays, and the history shows `Unpinned "<Field>"`

### Requirement: History with Undo

The Edit tab SHALL end with a "History" section listing the latest 20 versions of this widget, newest first, each with its label and time: `Changed "<Field>"`, `Pinned "<Field>"`, `Unpinned "<Field>"`, `Undid "<Field>"`, `AI edit: "<request>"`. Its header row SHALL hold a ghost `IconButton` with the `undo-2` icon named `Undo: <label of the latest entry>`. Undo SHALL be enabled only when the latest entry of the widget is the current version of the dashboard; it SHALL revert to the version before that entry with `expectedVersion` set to the current version, and a conflict SHALL reload the dashboard and say so. When a newer version exists it SHALL be disabled with the tooltip "A newer change exists. Undo works on the latest change only." Undo of an older entry and redo SHALL NOT exist; an undo is itself an entry.

#### Scenario: Undo the last manual change

- **WHEN** a person unpins "Which change is good" and presses Undo
- **THEN** the dashboard goes back to the version before, the pin is pressed again, and the history shows `Undid "Which change is good"`

#### Scenario: A newer change

- **WHEN** another widget was saved after this widget's latest entry
- **THEN** Undo is disabled and says why

#### Scenario: AI edits

- **WHEN** the widget was edited with the model
- **THEN** the history shows `AI edit: "<the instruction, cut to 80 characters>"` in order, and Undo reverts it like a manual change
