## MODIFIED Requirements

### Requirement: The Activity tab and its framed table (3 of 3)

The tab bar SHALL show no action on this tab, and the line under the tabs runs inset to inset (`app-navigation` "The tab bar holds the tabs only"). The framed table SHALL be 960 px wide, or as wide as a narrower window allows ("Fixed columns of the Activity table").

#### Scenario: Activity is at most 960 px wide

- **WHEN** an admin opens `#/alerts/activity` in a 1920 px window
- **THEN** the tab bar has no action, the line under the tabs runs from 40 px to 1880 px, and the framed table of events is 960 px wide, its left border 40 px from the left edge of the window

### Requirement: The Where column

The column "Dashboard" of "The Activity list" SHALL be "Where". For "Source added", "Source changed", "Source deleted" and `replace` entries it names the source; for any other entry the dashboard of `dashboardId`, else the source of `sourceId`. "—" only when the entry has neither. A missing one reads "Deleted dashboard" or "Deleted source" in `text-muted`.

#### Scenario: A source event

- **WHEN** a value rule of the source "Shop orders" was added from a dashboard's chat
- **THEN** its Where reads "Shop orders"

#### Scenario: A query and a global setting

- **WHEN** a `run` entry has both ids, and a "Sample values: on" entry has neither
- **THEN** the first reads the dashboard's title and the second "—"

### Requirement: Event names say what happened to what

Line 1 of "The event column" SHALL read: a `delete` entry "Dashboard deleted" with a `dashboardId`, else "Source deleted"; a `settings` entry with a `sourceId` "Source added" when its text is that of a new source ("Added source …"), else "Source changed"; without a `sourceId` "Settings changed". Other kinds keep their word. The options of the Event filter are unchanged.

#### Scenario: Deletions

- **WHEN** a source is deleted with one dashboard
- **THEN** one entry reads "Source deleted" and one "Dashboard deleted"

#### Scenario: A value rule and a switch

- **WHEN** a value rule is removed and sample values are switched on
- **THEN** the first reads "Source changed" and the second "Settings changed"

#### Scenario: A new source

- **WHEN** the CSV source "Shop orders" is added
- **THEN** the entry reads "Source added" over "CSV", with Where "Shop orders"

### Requirement: The second line does not repeat the name

Line 2 SHALL drop from the entry's text what line 1 or Where already say. For "Source added" it is the type alone ("CSV", "PostgreSQL", "MySQL", "MariaDB"). A text of a shape the app does not know is shown as it is. With no text it is the `widgetTitle` or nothing, never the dashboard's title. Stored texts and the API answer SHALL NOT change.

#### Scenario: A removed rule

- **WHEN** the text is "Value rule removed (3 spellings) in “channel” (Shop orders)"
- **THEN** line 2 reads "Value rule removed (3 spellings) in “channel”"

#### Scenario: A deleted dashboard with jobs

- **WHEN** the text is "Deleted dashboard Sales, and 2 alerts and reports"
- **THEN** line 2 reads "With 2 alerts and reports"

#### Scenario: A replaced file

- **WHEN** the text is "Replaced the file of Shop orders (3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets)"
- **THEN** line 2 reads "3 rows, 3 columns; 1 added, 0 removed, 0 retyped, 0 affected widgets"

#### Scenario: An older removal

- **WHEN** the stored text is "Value rule removed in “channel” (Shop orders)"
- **THEN** line 2 reads "Value rule removed in “channel”"

## ADDED Requirements

### Requirement: Fixed columns of the Activity table

The Activity columns SHALL have fixed widths, padding included: Time 56 px, By 128, Where 176, Status 112, Took 64, chevron 52; Event takes the rest (about 370 px). This replaces the Event width of 400 px and the content widths of "The Activity list" and of its scenario "Event fills, the rest fits". Loading older events SHALL NOT move a column.

#### Scenario: A wide window

- **GIVEN** an admin in a 1440 px window
- **THEN** the framed table is 960 px wide with no sideways scroll, Took is whole, the chevron is in view and Event is about 370 px

#### Scenario: Older events

- **WHEN** "Load older events" brings an entry with a longer name than any before
- **THEN** every column keeps its left edge and width

### Requirement: Long values in By, Where and Status

A By, Where or Status value wider than its column SHALL wrap to at most two lines and then end with "…", with the whole value as the cell text's tooltip (`title`) and in the DOM. This replaces, for these three columns, "wraps and is not cut with an ellipsis" of "The Activity list". Event keeps wrapping with no cut; Time and Took stay on one line.

#### Scenario: A long name in Where

- **GIVEN** a source named with 80 characters
- **THEN** its Where shows two lines ending in "…", and the tooltip shows the whole name

### Requirement: A narrow window

In a window narrower than the table needs, Event SHALL shrink first, down to 240 px (the table is then 828 px plus its frame). Narrower still, the table SHALL scroll sideways inside its frame, and the chevron column, header cell included, SHALL stay pinned at the right edge over the scrolled columns. The page itself SHALL NOT scroll sideways.

#### Scenario: Event shrinks

- **WHEN** the frame has 900 px
- **THEN** there is no sideways scroll and Event is about 310 px

#### Scenario: Pinned chevron

- **WHEN** the tab is shown in a 700 px window and the table is scrolled to its start
- **THEN** the chevron of every row is visible at the right edge and opens the row
