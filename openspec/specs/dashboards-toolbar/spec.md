# dashboards-toolbar Specification

## Purpose
TBD - created by archiving change dashboards-page-tools. Update Purpose after archive.

## Requirements

### Requirement: The toolbar row of the Dashboards page

The Dashboards page SHALL show the toolbar row of `app-navigation` "List page layout" only when there is at least one dashboard (not with the empty page, not while loading, not after a failed load). The row SHALL hold, from the inset line, the search field (320 px wide), then the Source trigger `space-2` after it, then the count and then the Sort trigger, each `space-4` after the one before. Nothing is aligned right. From the row to the grid of cards SHALL be `space-6` (24 px). The search, the Source and the Sort SHALL be controls of the page's list only: they change nothing stored and send nothing.

#### Scenario: The row

- **GIVEN** nine dashboards on two sources and a 1440 px window
- **WHEN** Dashboards is shown
- **THEN** the toolbar row is the first row under the top bar with a 320 px search field and "Source: All" 8 px apart, then "9 dashboards" and "Sort: Last updated" each 16 px after the one before, all from the inset line, and the grid starts 24 px under it

Below 640 px the row SHALL wrap into three lines: the search field at the full width of the content; then Source and Sort side by side from the inset line; then the count on its own line under them. The lines SHALL be `space-2` apart and the focus order SHALL stay search, Source, Sort.

#### Scenario: A narrow window

- **GIVEN** a 390 px window
- **WHEN** Dashboards is shown
- **THEN** the search field is as wide as the content, under it "Source: All" and "Sort: Last updated" are side by side from the inset line on one line, and "9 dashboards" is on its own line under them

#### Scenario: No dashboard, no row

- **WHEN** there is no dashboard
- **THEN** the page shows the empty state and no toolbar row

### Requirement: SearchField

The design system SHALL provide `SearchField` (Figma SearchField component 856:6172): a text field with a leading `search` icon, a placeholder, and, while it holds text, a trailing clear button (an "x", named "Clear search"). The clear button and Escape SHALL empty the field and keep the focus in it; Escape in an empty field SHALL do nothing. The field SHALL be a `search` landmark's input (`type="search"` semantics without the browser's own clear mark), named by its placeholder text, and its width SHALL be set by its container (320 px on this page), shrinking when the container is narrower. It SHALL use tokens only and look right in the light and the dark theme.

#### Scenario: Clear and Escape

- **GIVEN** the field holds "invoices" and has focus
- **WHEN** a person presses Escape, and in another case presses the clear button
- **THEN** the field is empty and still has focus in both cases

#### Scenario: Escape in an empty field

- **WHEN** the field is empty and Escape is pressed
- **THEN** nothing changes and the focus stays

### Requirement: Search

The search field SHALL have the placeholder "Search dashboards and widgets". It SHALL filter the list as the person types (no button, no wait) and ignore case. The text SHALL be split on spaces into words; a dashboard SHALL stay in the list when each word is contained, case-insensitively, in at least one of: the dashboard's name, the name of its source, the title of one of its widgets, or the type of one of its widgets written as "KPI", "Line chart", "Bar chart", "Table" or "Filter". Different words MAY match different things. Leading and trailing spaces and an empty text SHALL mean no search. Letters with accents are not folded.

#### Scenario: A dashboard name

- **GIVEN** dashboards "Sales overview" and "Support"
- **WHEN** a person types "sales"
- **THEN** only "Sales overview" is listed, as the person types and ignoring case

#### Scenario: Several words

- **GIVEN** a dashboard "Sales overview" on the source "Shop DB" with a KPI card titled "Revenue"
- **WHEN** a person types "shop kpi"
- **THEN** it is listed (one word matches the source, one the widget type), and "shop kpi cats" does not list it

#### Scenario: A widget type

- **GIVEN** nine dashboards, three with a line chart
- **WHEN** a person types "line chart"
- **THEN** the three are listed

#### Scenario: A widget title

- **WHEN** a person types "invoices" and one dashboard has a widget titled "Open invoices"
- **THEN** that dashboard is listed

### Requirement: The match line

When a search matches inside a dashboard's widgets, its card SHALL show one more line under the meta line, in `label` and `text-default`: the widget types and titles that matched, as "KPI: Revenue, Orders", the widgets of one type grouped after its name and separated by ", ", the groups joined with " · " in the order of the types' first appearance in the dashboard ("KPI: Revenue, Orders · Line chart: Revenue by month"). The line SHALL be one line with an ellipsis. A widget is shown when its type or its title contains a word that the name and the source did not already match; only widgets with a title are listed ("KPI: Orders"), and when none of the matched widgets of a type has a title the type stands alone ("KPI", "Filter"), never "KPI: Orders + 1" or "KPI: KPI, Orders" (the designer's decision, #878). There SHALL be no line when the name or the source matched on its own (every word matched the name or the source) and no line with no search.

#### Scenario: Type and titles

- **GIVEN** a dashboard "Sales" with KPI cards "Revenue" and "Orders" and a line chart "Margin"
- **WHEN** a person types "kpi"
- **THEN** its card shows "KPI: Revenue, Orders" under the meta line, and the line chart is not named

#### Scenario: Only named widgets

- **WHEN** a person types "kpi" and a dashboard has a KPI with no title and a KPI "Orders"
- **THEN** the line reads "KPI: Orders", and with no titled KPI it reads "KPI"

#### Scenario: Two types

- **WHEN** a person types "revenue" and a dashboard has a KPI "Revenue" and a line chart "Revenue by month"
- **THEN** the line reads "KPI: Revenue · Line chart: Revenue by month"

#### Scenario: The name matched

- **WHEN** a person types "sales" and the dashboard is named "Sales overview"
- **THEN** the card has no match line, though one of its widgets is titled "Sales by region"

#### Scenario: A long line

- **WHEN** the matched titles do not fit the card
- **THEN** the line stays one line and ends with an ellipsis

### Requirement: Source and Sort

Source and Sort SHALL be borderless triggers (the `quiet` look of `FilterTrigger` or an equal control): no fill and no border at rest, `surface-hover` on hover and while open, a label and a value, a chevron, the canvas focus ring on keyboard focus, and the accessible name "<label>: <value>". Source SHALL have the label "Source" and the value "All" or the source's name; Sort the label "Sort" and the value "Last updated" (the default) or "Name A–Z". Each SHALL open a menu of single choices with a check at the chosen one. Source SHALL list only the sources that have at least one dashboard the person can see, after "All", A to Z by name (case-insensitive, numbers in order); the dashboards whose source the person cannot read SHALL be one choice "Other sources" (there can be several such sources), last; choosing it lists them, and their cards keep "Another source" in the meta line. Source SHALL NOT be drawn when the list has only one source. "Last updated" SHALL order by `updatedAt`, newest first, then by id; "Name A–Z" SHALL order by name case-insensitively with numbers in order, then by `updatedAt`, newest first. A search and a source SHALL narrow together (a dashboard must pass both).

#### Scenario: Triggers at rest

- **WHEN** the toolbar row is shown with the pointer elsewhere
- **THEN** "Source: All" and "Sort: Last updated" have no fill and no border, and on hover and while open have `surface-hover`

#### Scenario: Source choices

- **GIVEN** dashboards on "Shop DB" (2), "Sales CRM" (1) and a source with no dashboard
- **WHEN** Source is opened
- **THEN** it lists "All", "Sales CRM", "Shop DB" in that order and not the source with no dashboard

#### Scenario: Sources the person cannot read

- **GIVEN** dashboards on "Shop DB" and on two sources the person cannot read
- **WHEN** Source is opened
- **THEN** it lists "All", "Shop DB", "Other sources" in that order, choosing "Other sources" lists the dashboards of both unreadable sources, and their cards read "Another source · …"

#### Scenario: One source

- **GIVEN** every dashboard is on one source
- **WHEN** the page is shown
- **THEN** there is no Source trigger and the search field is the only control at the left

#### Scenario: Sort by name

- **GIVEN** "beta", "Alpha" and "alpha 2", updated in that order, the last newest
- **WHEN** Sort is set to "Name A–Z"
- **THEN** the list reads "Alpha", "alpha 2", "beta"

#### Scenario: Search and source together

- **WHEN** a person types "sales" and chooses the source "Shop DB"
- **THEN** only the dashboards on "Shop DB" whose name, source, widgets match are listed

### Requirement: The count

The count SHALL read "9 dashboards" or "1 dashboard"; while a search or a source narrows the list it SHALL read "3 of 9 dashboards" (also "0 of 9 dashboards" and "1 of 9 dashboards"), the total being all the dashboards the person can see, not the page read. It SHALL be in `label` and `text-muted` and announced politely to screen readers (`role="status"`, `aria-live="polite"`), so a person typing hears the new number.

#### Scenario: The words

- **GIVEN** nine dashboards
- **WHEN** nothing is narrowed, and then a search leaves three
- **THEN** the count reads "9 dashboards" and then "3 of 9 dashboards"

#### Scenario: One dashboard

- **GIVEN** one dashboard
- **WHEN** the page is shown
- **THEN** the count reads "1 dashboard"

#### Scenario: Announced

- **WHEN** the count changes while the person types
- **THEN** it is in a polite live region and takes no focus

### Requirement: No results

With a search or a source that leaves no dashboard, the toolbar SHALL stay and under it (the same distance as the grid) SHALL be an `EmptyState`, centred and without an illustration (`showIllustration` false: it would jump in while the person types): the heading "No dashboards found", the text "Nothing matches “invoices”. Try another word or a widget name." (the typed text between the curly quotes, trimmed; with only a source chosen and no text, "This source has no dashboards."), and a secondary button "Clear search". When a source is chosen too, the button SHALL read "Clear search and source" and clear both; with a source only, "Clear source". Clearing SHALL return the focus to the search field. The page SHALL NOT show this state for a person with no dashboard (that is the empty page).

#### Scenario: Nothing found

- **GIVEN** nine dashboards
- **WHEN** a person types "invoices" and nothing matches
- **THEN** the toolbar stays with "0 of 9 dashboards", and under it, centred and with no illustration, are "No dashboards found", "Nothing matches “invoices”. Try another word or a widget name." and "Clear search"

#### Scenario: Only a source

- **GIVEN** the source "Shop DB" is chosen, the search is empty, and its last dashboard is deleted
- **WHEN** the list is recomputed
- **THEN** the heading is "No dashboards found", the text "This source has no dashboards." and the button "Clear source"

#### Scenario: Search and source

- **WHEN** a source is chosen as well
- **THEN** the button reads "Clear search and source" and one press empties the field, sets Source to "All" and lists the nine dashboards

### Requirement: The state is kept

The search text, the source and the sort SHALL survive opening a dashboard and coming back (the browser's Back button, the "Dashboards" link of the dashboard page, and a reload). They SHALL be in the address as a query of the hash route, `#/dashboards?q=invoices&source=<source id>&sort=name`, each key only when it is not its default (an empty text, "All", "Last updated"); typing SHALL replace the address and add no history entry. A source id that is not in the list, and a `sort` that is not `name`, SHALL be ignored as the default. Another list page SHALL NOT read them. Nothing is stored on the server or in the browser's storage.

#### Scenario: Back from a dashboard

- **GIVEN** a search "invoices" and Source "Shop DB"
- **WHEN** a person opens a dashboard and presses Back
- **THEN** the field holds "invoices", Source reads "Shop DB" and the list is narrowed the same way

#### Scenario: Defaults are not in the address

- **WHEN** nothing is typed or chosen
- **THEN** the address is `#/dashboards`

#### Scenario: A source that is gone

- **WHEN** the address names a source id with no dashboard in the list
- **THEN** Source reads "All" and the list is not narrowed by it

### Requirement: Every dashboard is searched

The page SHALL read all the pages of `GET /api/v1/dashboards` (`limit` 200, then `offset=<next>` until `next` is `null`) before it draws the list, so that the search, the Source choices and the count cover every dashboard the person can see, not the first 200. A failed read of any page SHALL show the page's error, "The dashboards could not be loaded." with "Try again". The search and the sort SHALL run in the browser over the rows read (`layout[].type` and `layout[].title`); no search or sort parameter is sent.

#### Scenario: More than one page

- **GIVEN** 230 dashboards, 11 of them on a source "Archive"
- **WHEN** the page is shown
- **THEN** two reads are made (`limit=200`, then `offset=200`), the count reads "230 dashboards", Source lists "Archive", and a search finds a dashboard from the second page

#### Scenario: A failed second page

- **WHEN** the second read answers 500
- **THEN** the page shows "The dashboards could not be loaded." and "Try again", and no partial list

### Requirement: The list after a change

After a rename, a duplicate or a delete on a card, the list SHALL be recomputed with the current search, source and sort: a renamed dashboard is matched by its new name but keeps its place in the list: it does not move, under "Last updated" or "Name A–Z", until the list is opened again (a reload, or coming back to the page) or the sort changes (the person is looking at that card and the focus returns to its title; a jump would read as if it had disappeared), a deleted one leaves the count, and when the last dashboard of a search or a source is deleted the "No results" state appears; when the last dashboard of the page is deleted the empty page appears and the toolbar row goes.

#### Scenario: Rename under "Last updated"

- **GIVEN** the sort is "Last updated" and a person renames the third card
- **WHEN** the rename is saved
- **THEN** the card shows its new name in the third place and the focus is on its title; after a reload, or after the sort is changed and set back, it is the first

#### Scenario: Deleting the last match

- **GIVEN** a search that leaves one dashboard
- **WHEN** it is deleted
- **THEN** the count reads "0 of 8 dashboards" and "No dashboards found" is shown

#### Scenario: Deleting the last dashboard

- **GIVEN** one dashboard and no search
- **WHEN** it is deleted
- **THEN** the empty page is shown and no toolbar row
