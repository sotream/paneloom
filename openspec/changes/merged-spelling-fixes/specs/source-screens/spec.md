## MODIFIED Requirements

### Requirement: The Value rules list

`#/sources/<id>` SHALL show, under the tables and only when the source has a rule, a section “Value rules” with every rule of the rules list, grouped by column (heading: table and column; for CSV the column only). A rule with `active: false` SHALL be greyed (`text-muted`), marked “column not in the file” (CSV) or “column not in the source”, and have only `Remove rule` in its ⋯ menu. A viewer SHALL see no button and no menu. A Choices row opens it at its column. Nothing writes to the source.

#### Scenario: Two columns

- **GIVEN** one rule on `city` and two on `status`
- **THEN** two groups, `city` with a table of one row and `status` of two, each row with its spellings and counts, and `Edit name` and a ⋯ menu for an editor

#### Scenario: A rule whose column is gone

- **GIVEN** a rule on `city` and a file with no `city`
- **THEN** the row is greyed, reads “column not in the file”, and its ⋯ menu holds only `Remove rule`

#### Scenario: Remove

- **WHEN** an editor picks `Remove rule` in the ⋯ menu and then presses `Remove rule` in the dialog
- **THEN** a `DELETE` is sent, the row is gone, and the widgets that used the rule change on their next run

#### Scenario: No rule

- **WHEN** the source has no rule
- **THEN** the section is not shown

#### Scenario: A viewer

- **WHEN** a viewer opens the source page
- **THEN** the list shows with no `Edit name` and no ⋯ menu

## ADDED Requirements

### Requirement: The Value rules table

Under the heading a muted `body` line SHALL read “Spellings that count as one value in every dashboard on this source. The file doesn’t change.” (“source” for a database). Each column’s rules SHALL be a page-style table 700 px wide (less in a narrow window): Name 160 px, actions 160 px (224 with Undo merge), Spellings the rest. One row per rule; Spellings lists each spelling with its row count, separated by " · ", wrapping; an invisible difference is quoted in monospace.

#### Scenario: Spellings

- **GIVEN** a rule of `free` (8,111 rows) and `Free` (33 rows)
- **THEN** the cell reads “free 8,111 · Free 33”

#### Scenario: A wide window

- **WHEN** the page is wider than 700 px
- **THEN** the table stays 700 px wide, before and after a merge

### Requirement: The actions of a Value rules row

For an `editor` or `admin` a row SHALL show one button, `Edit name`, and a ⋯ menu button named “Actions for <name>”. The menu holds `Remove rule` (danger tone); other changes add their items above it. An inactive rule has no `Edit name`. No `Remove` button is in the row.

#### Scenario: Open the menu

- **WHEN** an editor opens the ⋯ menu of the rule `email`
- **THEN** it holds `Remove rule` and nothing has been sent

### Requirement: Editing a name in the Value rules table

`Edit name` SHALL open a field in the Name cell, named “Name shown on charts” for assistive technology only, with `Save` and `Cancel` in the actions cell; `Save` is a `PATCH`, `Escape` cancels and `Enter` saves. A failed save or removal SHALL show "The change was not saved. Try again." in that rule's row.

#### Scenario: Edit in place

- **WHEN** an editor presses `Edit name`
- **THEN** the field is in the Name cell, focused, and `Save` and `Cancel` are in the actions cell

### Requirement: Removing rules asks first

`Remove rule` in a row's menu and `Undo` in Choices SHALL send nothing until confirmed in a dialog with `Cancel` (focused) and one danger button. One rule: title “Remove the rule “<name>”?”, button `Remove rule`. `Undo` of two or more rules: title “Separate all <g> groups in “<column>”?”, button `Separate`; confirming removes every rule of the column.

#### Scenario: Remove one rule

- **WHEN** an editor picks `Remove rule` for the rule `email`
- **THEN** the dialog “Remove the rule “email”?” opens and no `DELETE` has been sent

#### Scenario: Undo of six groups

- **WHEN** an editor presses `Undo` in Choices on `channel` with six rules
- **THEN** the dialog “Separate all 6 groups in “channel”?” opens, and `Cancel` leaves all six

#### Scenario: Undo of one rule

- **WHEN** an editor presses `Undo` on a row of one rule `email`
- **THEN** the dialog of `Remove rule` for `email` opens

### Requirement: What the removal dialog says

For one rule the text SHALL be “<spellings> will show as separate values again.” (quoted, at most 5, then "and N more"; one spelling: “… will show again as stored.”). For several groups: “They will show as separate values again.” Then, when `dashboards` > 0, “The numbers will change in <n> dashboard(s).”, then “Your file stays as it is.” (CSV) or “Your database stays as it is.”. An inactive rule shows only the last sentence.

#### Scenario: Two spellings in two dashboards

- **GIVEN** a CSV source and the rule `email` of `email` and `email `, read by 2 dashboards
- **THEN** the text reads “email” and “email ” will show as separate values again. The numbers will change in 2 dashboards. Your file stays as it is.

#### Scenario: No dashboard

- **GIVEN** a rule whose column no dashboard reads
- **THEN** the sentence about dashboards is left out

### Requirement: The meta line of a CSV source page

The page of a CSV source SHALL have the meta line “CSV file · <rows> rows · <columns> columns · Uploaded <date>”, with the currency before “Uploaded” when one is set.

#### Scenario: A CSV

- **WHEN** a CSV of 120 rows and 4 columns, uploaded on 12 Dec, is opened
- **THEN** the meta reads “CSV file · 120 rows · 4 columns · Uploaded 12 Dec”
