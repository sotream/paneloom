## ADDED Requirements

### Requirement: The ⋯ menu of a source page

For an `admin` the page `#/sources/<id>` SHALL have in its header the ⋯ menu of that source's card (“A source card”, “Activity in the source card menu”): one component, so the same name, items, order, dialogs and rules for role, type and session. Rename edits the title in place as on the card. Every change shows on the page without a reload. After Delete source the app SHALL go to `#/sources`. Nobody else has the button.

#### Scenario: A CSV source

- **WHEN** an admin signed in with OIDC opens the ⋯ of a CSV source's page
- **THEN** it holds Rename, Currency…, Replace file, Access…, Activity, a divider and Delete source

#### Scenario: A database, token mode

- **WHEN** the static token opens the ⋯ of a PostgreSQL source's page
- **THEN** it has no Replace file and no Access…

#### Scenario: Not an admin

- **WHEN** an editor or a viewer opens the page
- **THEN** there is no ⋯ button

#### Scenario: Delete

- **WHEN** an admin confirms Delete source
- **THEN** the Sources page shows without that source

### Requirement: Replace file on the source page

When Replace file was started on the source page, the page SHALL stay open and read the source, its columns, value rules and excluded rows again. The Notice of “The result of a replacement stays on the Sources page” SHALL show first under the header, with the same texts and links: the success one until the person leaves the page, the warning one as on Sources.

#### Scenario: Nothing broke

- **WHEN** a replacement from the source page succeeds and breaks no widget
- **THEN** the page shows the new columns, “Updated just now” and the success Notice, and the address is unchanged

### Requirement: Updated after a replacement

A CSV source whose file was replaced SHALL read “Updated <time>” in place of “Uploaded <time>”, with the time of the last replacement (`replacedAt`), on its card and in the meta line of its page. Before a replacement it reads “Uploaded <time>”. A rename or a change of currency or access does not count. This replaces “Uploaded” of “A source card” for such a source.

#### Scenario: Replaced 2 hours ago

- **GIVEN** a CSV uploaded on 12 Dec and replaced 2 hours ago
- **THEN** the card reads “Updated 2 h ago · Used in 2 dashboards” and the page's meta line ends “Updated 2 h ago”

#### Scenario: Never replaced

- **GIVEN** a CSV renamed today and never replaced
- **THEN** it still reads “Uploaded”

### Requirement: Pinned actions on the source page

When the table of Value rules or Excluded rows is wider than its frame it SHALL scroll sideways inside it, columns keeping their widths, with the actions column, header cell included, pinned at the right edge. A pinned cell SHALL have an opaque fill, its row's own, and a 1 px `border-default` line at its left while the table scrolls. Every other column SHALL be readable in full at some scroll position.

#### Scenario: Excluded rows at 400 px

- **WHEN** an editor opens the page in a 400 px window and scrolls the table to its end
- **THEN** “Excluded by” is whole beside “Include again”, and no text shows through the pinned cell at any position

#### Scenario: Value rules at 400 px

- **WHEN** the page is shown in a 400 px window
- **THEN** `Edit name` and ⋯ of every row are visible on one line at the right edge and work, and the page itself does not scroll sideways

## MODIFIED Requirements

### Requirement: The meta line of a CSV source page

The page of a CSV source SHALL have the meta line “CSV file · <rows> rows · <columns> columns · Uploaded <time>”, with the currency before “Uploaded” when one is set. <time> is written as “Relative time” of `app-navigation` says, with the full date and time in its `title`. After a replacement it is “Updated <time>” (“Updated after a replacement”).

#### Scenario: A CSV

- **WHEN** a CSV of 120 rows and 4 columns, uploaded on 12 Dec, is opened on 27 Dec
- **THEN** the meta reads “CSV file · 120 rows · 4 columns · Uploaded 12 Dec”

### Requirement: The Value rules table

Under the heading a muted `body` line SHALL read “Spellings that count as one value in every dashboard on this source. The file doesn’t change.” (“source” for a database). Each column’s rules SHALL be a page-style table 700 px wide, scrolling sideways in a narrower window: Name 160 px, actions 160 px (224 with Undo merge), Spellings the rest. One row per rule; Spellings lists each spelling with its row count, separated by " · ", wrapping; an invisible difference is quoted in monospace.

#### Scenario: Spellings

- **GIVEN** a rule of `free` (8,111 rows) and `Free` (33 rows)
- **THEN** the cell reads “free 8,111 · Free 33”

#### Scenario: A wide window

- **WHEN** the page is wider than 700 px
- **THEN** the table stays 700 px wide, before and after a merge

### Requirement: Step 1 of the merge dialog picks values

Step 1, titled “Merge “<name>” with…”, SHALL hold a focused search field and the other values of the column as `FilterOption` rows with a checkbox and the row count, largest first. A search keeps the picks; with no match it reads “No values match “<search>”.”. Footer: “<n> selected” at the left, `Cancel` and `Continue` at the right; `Continue` is disabled with nothing picked. When the dialog takes the window's width less 16 px margins, “<n> selected” is on its own line above the buttons.

#### Scenario: A search keeps the picks

- **GIVEN** two values picked
- **WHEN** the person types a search that hides them
- **THEN** the footer still reads “2 selected”

#### Scenario: Nothing found

- **WHEN** the person types “xyz” and no value matches
- **THEN** the dialog reads “No values match “xyz”.”

#### Scenario: A narrow window

- **WHEN** step 1 is shown in a 400 px window with two values picked
- **THEN** the dialog is 368 px wide and “2 selected” is above `Cancel` and `Continue`
