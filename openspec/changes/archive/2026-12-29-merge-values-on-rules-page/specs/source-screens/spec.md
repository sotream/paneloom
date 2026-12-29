## MODIFIED Requirements

### Requirement: The name field shows a refused name

When saving a rule's name is answered `409` `name_taken`, the Value rules list SHALL keep the field open with the typed text and show under the row: “<name>” is already a value here. Choose another name, or merge them. “merge them” opens step 2 of the merge dialog with that value picked. The line goes when the text changes. The app makes no check of its own.

#### Scenario: Refused

- **GIVEN** rules `email` and `in_app`
- **WHEN** an editor saves “email” as the name of `in_app`
- **THEN** the line is under the row, the chart still shows both channels, and “merge them” opens “Merge “in_app” and “email”?”

## ADDED Requirements

### Requirement: Merge with on a value rule

Each active rule SHALL have, for an editor or admin, `Merge with…` in its ⋯ menu, then a divider, then `Remove rule`. It opens one 440 px dialog of two steps. Nothing changes before `Merge`; `Cancel` and closing the dialog send no change.

#### Scenario: The menu

- **WHEN** an editor opens the ⋯ menu of a rule
- **THEN** it holds `Merge with…`, a divider and `Remove rule`

### Requirement: Step 1 of the merge dialog picks values

Step 1, titled “Merge “<name>” with…”, SHALL hold a focused search field and the other values of the column as `FilterOption` rows with a checkbox and the row count, largest first. Several can be picked; a search keeps the picks. Footer: “<n> selected” at the left, `Cancel` and `Continue` at the right; `Continue` is disabled with nothing picked.

#### Scenario: A search keeps the picks

- **GIVEN** two values picked
- **WHEN** the person types a search that hides them
- **THEN** the footer still reads “2 selected”

### Requirement: Step 2 of the merge dialog shows the merge

Step 2, titled “Merge <n> values?” (“Merge “<a>” and “<b>”?” for two), SHALL list every value with its spellings and counts, largest first, then the field “Name shown on charts” with the name of the largest, then the effect line. Footer: `Back` at the left, `Cancel` and `Merge` at the right. `Back` keeps the picks. A list too long for the window scrolls; the field and footer stay.

#### Scenario: Back

- **WHEN** the person presses `Back`
- **THEN** step 1 shows with the same values picked

### Requirement: The effect line of a merge

The line SHALL read “<rows> rows will count as one value. The numbers will change in <n> dashboard(s). Your file stays as it is.”, `<rows>` the sum over all values, digits grouped. A database source says “database” for “file”. With no dashboard the middle sentence is left out.

#### Scenario: Two dashboards

- **WHEN** the values hold 6,939 rows of a CSV column read by 2 dashboards
- **THEN** the line reads “6,939 rows will count as one value. The numbers will change in 2 dashboards. Your file stays as it is.”

### Requirement: A merged row shows what was merged

After `Merge` the list SHALL show one row. For a rule with `merged`, its Spellings cell has the spellings of the largest value on the first line, and each other value on its own line: “Merged with <spellings with counts>”, separated by “ · ”. An invisible difference is quoted.

#### Scenario: Merged values

- **GIVEN** `email` merged with a value of `in_app` 1,343 rows and “in_app ” 6
- **THEN** its second line reads “Merged with in_app 1,343 · “in_app ” 6”

### Requirement: Undo merge on a value rule

A rule with `canUndo` SHALL show, for an editor or admin, a button `Undo merge` before `Edit name`. It undoes the latest merge as a whole; the list shows the restored rules, with the row's error line when the call fails. The button and the “Merged with” lines stay while the merge can be undone.

#### Scenario: Undo merge

- **WHEN** an editor presses `Undo merge`
- **THEN** the earlier rules are listed again

#### Scenario: A spelling was added

- **WHEN** the chat adds a spelling to a merged rule
- **THEN** it has no `Undo merge` and no “Merged with” line
