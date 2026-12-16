## MODIFIED Requirements

### Requirement: List page layout

The list pages Dashboards, Sources and Monitoring SHALL be laid out in these rows, top to bottom, from `layout-page-inset` at the left, not centred ("Page inset"):

1. The top bar (`AppNav`).
2. The tab bar, only on a page that has sub-pages (Monitoring: Alerts | Reports). It SHALL sit directly under the top bar and use the design-system `Tabs`, 48 px high, with the tabs only and no action ("The tab bar holds the tabs only"). Its bottom line runs the full width of the page, from the left inset to the right inset.
3. The toolbar row, at most one, the first row of the content, as "The toolbar row of a list page" says: it starts on the inset line, nothing in it is aligned right, and it holds, in this order, the page's action, the search and filters, the count and Sort. It is drawn only while the list has at least one item: not while it is empty, loading or failed. Filters are not an action, and "Add source" and "New dashboard" are not in `AppNav` or the tab bar except that "New dashboard" stays in the top bar as a global action.
4. The content: the list, the form or the empty state. With an empty list there SHALL be no toolbar row and the action SHALL be in the empty state only, nowhere else on the page.

None of these pages SHALL show a visible page title, empty or not. Each SHALL keep one `h1`, visually hidden (in the accessibility tree, not drawn), that takes focus after a navigation as "Page header" says: "Dashboards", "Sources" and "Monitoring". The current item of the top bar tells where the person is. "New dashboard" stays in the top bar as a global action.

The rows are spaced as "Spacing of a list page" says. Settings SHALL use the top bar and the tab bar of these rows in the same way, with no visible page title and the visually hidden `h1` "Settings" ("Settings tabs"). The dashboard page and View data keep their header (the link to the parent, the name, the meta row and the actions): it is content, not a page title.

#### Scenario: Sources with sources, for an admin

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** no page title is drawn, the page starts 40 px from the left edge and is not centred, `getByRole("heading", { level: 1 })` is "Sources" and is visually hidden, the toolbar row is 32 px under the top bar with "Add source" first on the inset line and "2 sources" after it, and the grid of cards starts 24 px under the toolbar row

#### Scenario: Sources for an editor

- **GIVEN** an editor and two sources
- **WHEN** `#/sources` is shown
- **THEN** the toolbar row holds "2 sources" only, on the inset line, and the grid of cards starts 24 px under it

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with three dashboards
- **THEN** no page title is drawn, the toolbar row is 32 px under the top bar, the first row of cards is 24 px under the toolbar row, and New dashboard is in the top bar only

#### Scenario: An empty Reports tab

- **GIVEN** the caller sees no report
- **WHEN** `#/alerts/reports` is shown
- **THEN** there is no toolbar row, the empty state is 48 px under the tab bar, and "New report" is on the page exactly once, in the empty state

#### Scenario: Reports with a report

- **GIVEN** the caller sees one report
- **WHEN** `#/alerts/reports` is shown
- **THEN** the tab bar holds the tabs only, the toolbar row is 32 px under it with "New report" first on the inset line and "1 report" after it, the table starts 12 px under the toolbar row, and "New report" is on the page exactly once

#### Scenario: The Alerts tab has no action

- **GIVEN** the caller sees two alerts
- **WHEN** `#/alerts` is shown
- **THEN** the toolbar row holds the count only ("2 alerts"), no button is outside the rows, and the table starts 12 px under the toolbar row

#### Scenario: Focus after a navigation

- **WHEN** the person follows the Monitoring item of the top bar
- **THEN** the visually hidden `h1` "Monitoring" has focus

#### Scenario: The tab bar

- **WHEN** `#/alerts` is shown in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line runs from 40 px to 1880 px and not as wide as the table, and the text of the "Alerts" tab is 40 px from the left edge of the window

#### Scenario: Settings is unchanged

- **WHEN** an admin opens `#/settings/general`
- **THEN** the page is as before above the content: no title "Settings" is drawn, `getByRole("heading", { level: 1 })` is "Settings" and is visually hidden, and the tabs are in the tab bar under the top bar; only what is below the tab bar changes ("One table look", "Framed settings lists")

### Requirement: All text sits on one line

All text of a list page SHALL sit on one line, `layout-page-inset` from the left edge: intro text, the first tab, the toolbar row, and the left edge of every frame ("One table look", "Framed settings lists"). Text inside a frame is further in by its cell padding. Nothing takes a negative inline margin: there SHALL be no `-12px` bleed on a table, a `SettingsRow`, a tab or a heading.

#### Scenario: Text on one line

- **WHEN** Webhooks is shown in a 1440 px window with one row
- **THEN** the brand, the first tab, the intro line, the toolbar row and the left border of the table are all 40 px from the left edge, and the Destination text is further in by the cell padding

#### Scenario: A bordered table

- **WHEN** View data is shown with its table
- **THEN** the left border of the table is 40 px from the left edge, and its text is further in by the table's own padding

#### Scenario: Settings with a control column

- **WHEN** `#/settings/data-privacy` is shown in a 1440 px window
- **THEN** the framed list starts 40 px from the left edge and the 88 px control column of each `SettingsRow` is inside it by the row padding, as in Figma 775:8835; see the decision on #528

#### Scenario: Settings

- **WHEN** `#/settings/general` is shown in a 1440 px window
- **THEN** the "General settings" tab text and the left border of the framed list are 40 px from the left edge, and nothing sticks out to the left of them

#### Scenario: No scroll at the narrowest

- **WHEN** a list page is shown in a 320 px window
- **THEN** the inset is 16 px and the page has no horizontal scroll

### Requirement: The empty state is centred in its block

An `EmptyState` SHALL be centred between the insets of the page: on a tabbed page, on Dashboards and on Sources, in the area from `layout-page-inset` at the left to `layout-page-inset` at the right edge of the window, not in a 960 px frame and not in a block as wide as a table. It replaces the whole page, so the sideways shift between "empty" and "a table" is accepted.

#### Scenario: Empty Reports tab

- **GIVEN** no report and a 1440 px window
- **WHEN** `#/alerts/reports` is shown
- **THEN** the empty state is centred horizontally between 40 px and 1400 px

#### Scenario: Empty Dashboards on a wide window

- **GIVEN** no dashboard and a 1920 px window
- **WHEN** `#/dashboards` is shown
- **THEN** the empty state is centred between 40 px and 1880 px, not in the window and not in a 1200 px area

#### Scenario: Empty Sources

- **GIVEN** no source and an admin in a 1440 px window
- **WHEN** `#/sources` is shown
- **THEN** the empty state is centred between the insets

### Requirement: Toolbar rows that stay

On Sources, "Add source" SHALL stay in the toolbar row, at its left. The Activity filters SHALL stay in a toolbar row, at its left, above the table. Neither SHALL move to the tab bar or to `AppNav`.

#### Scenario: Add source

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** "Add source" is the first item of the toolbar row, on the inset line, and `AppNav` has only "New dashboard" as an action

#### Scenario: Activity filters

- **WHEN** an admin opens `#/settings/activity`
- **THEN** the filters are at the left of the toolbar row above the table, and the tab bar holds the tabs only

### Requirement: Settings tabs

Settings SHALL be one screen with the tabs "General settings", "Data & privacy" and "Access tokens", using the design-system tabs pattern (arrow keys between tabs, one tab stop). The Access tokens tab SHALL be present for `admin` only and hold what the Access screen holds. The active tab SHALL be in the hash; the first tab's route stays `#/settings/general`. The tabs SHALL be in the tab bar of "List page layout" and "The tab bar": directly under the top bar, its first tab on the left text line of the page ("Page inset"), its bottom line from the left inset to the right inset ("The tab bar holds the tabs only"). There SHALL be no visible page title: the label "General settings" names the section, and it stays visible in the tab bar whichever tab is open. The tab's main action, where it has one, SHALL be the first item of the toolbar row of the tab ("The toolbar row of a list page"), not in the tab bar. The content of the open tab SHALL start `space-7` (32 px) under the tab bar.

#### Scenario: Switching tabs

- **WHEN** an admin selects Access tokens
- **THEN** the address is `#/settings/access-tokens` and a reload shows the same tab

#### Scenario: The Settings tab bar

- **WHEN** an admin opens `#/settings/webhooks` in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line runs from 40 px to 1880 px (inset to inset), the text of the "General settings" tab is 40 px from the left edge of the window, and the Webhooks tab's content starts 32 px under the tab bar, at most 960 px wide

#### Scenario: The first tab's name

- **WHEN** a person opens `#/settings/general`
- **THEN** the selected tab reads "General settings", and no tab reads "General" alone

### Requirement: Page inset

The list pages (Dashboards, Sources, Monitoring, Settings and the source page) SHALL start `layout-page-inset` from the left edge of the window, not centred. Dashboards, Sources and the source page are at most `layout-max-page` (1200 px) wide; on Monitoring and Settings the tab line runs to the right inset and the content is at most 960 px wide ("Page widths"). The top bar uses the same inset ("Top bar"); the dashboard canvas keeps `space-6` around it.

#### Scenario: Left-aligned

- **WHEN** Sources is shown in a 1920 px window
- **THEN** the page starts 40 px from the left edge, is at most 1200 px wide, and is not centred

#### Scenario: The canvas

- **WHEN** a dashboard is open in a 1440 px window
- **THEN** the canvas has `space-6` around it and the bar's brand is still 40 px from the left edge

### Requirement: Empty pages

An empty Dashboards or Sources page SHALL show an `EmptyState` as its first row, with no toolbar row and no action anywhere else on the page ("List page layout"). It SHALL have, centred and at most 440 px wide:

- the illustration of `illustrations` "Where each illustration goes" (440 × 240, smaller in a narrower container), shown while `showIllustration` is true (the default);
- 24 px (`space-6`) below the illustration, the heading in `heading` (16/24, weight 500; pending the token export);
- 4 px under the heading, the body in `body` and `text-muted`, one or two lines;
- 16 px below those, the action buttons, centred.

There is no 48 px icon tile and no other mark. The state SHALL be centred between the insets of the page ("The empty state is centred in its block"), `space-8` under the top bar (or the tab bar).

For Dashboards it SHALL read "Build your first dashboard" and "Describe what you want to see. Paneloom picks the widgets and shows the query behind every number." with a primary "New dashboard" button for an editor and an admin, and the illustration `paneloom-01`. With no source, both with `paneloom-02`:

- an admin SHALL read "Add your data", with the Sources text of "The empty Sources page" ("Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database.") and a primary "Add your data" button to `#/sources`;
- an editor who is not an admin SHALL see "No data yet" and "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." with no button, because only an admin can add a source.

A person who cannot act SHALL see the illustration, the heading and a line and no button. On Dashboards a viewer sees `paneloom-03`, "No dashboards yet" and "Dashboards your team creates will appear here.". On Sources a person who is not an admin sees `paneloom-02`, "No sources yet" and only the first sentence, "Ask an admin to connect a database or upload a CSV file." ("The empty Sources page").

The design-system `EmptyState` SHALL have one shape: an optional `illustration` (an `Illustration` `name`), `showIllustration` (boolean, default true; false hides the illustration, kept for a later empty state inside a panel or a widget: no screen sets it to false, and in a narrow container the illustration scales down instead), `heading`, the body, and optional `actions`; and the `page=alerts` variant of `alert-components` "EmptyState for alerts". The props `icon` and `mark` SHALL be removed. Each drawn variant SHALL be a story in light and dark: `Dashboards first`, `Dashboards no data`, `Dashboards viewer`, `Sources`, `Sources no access`, `Alerts`, `Reports`.

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with a source and no dashboard
- **THEN** the page shows `paneloom-01`, "Build your first dashboard" 24 px under it, the line and a primary "New dashboard" button, and no tile

#### Scenario: No button without the role

- **WHEN** a viewer opens an empty Dashboards page
- **THEN** `paneloom-03`, the heading "No dashboards yet", the line "Dashboards your team creates will appear here." and no button show

#### Scenario: An admin with no source

- **WHEN** an admin opens an empty Dashboards page and there is no source
- **THEN** `paneloom-02`, the heading "Add your data", the line "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." and a primary "Add your data" button to `#/sources` show

#### Scenario: An editor with no source

- **WHEN** an editor who is not an admin opens an empty Dashboards page and there is no source
- **THEN** `paneloom-02`, the heading "No data yet", the line "Ask an admin to connect a database or upload a CSV file. Then you can create dashboards here." and no button show, and no tile

#### Scenario: Left-aligned

- **WHEN** the empty page is shown in a 1440 px window
- **THEN** the state is no longer left-aligned: it is centred in the page content, at most 440 px wide, its illustration, heading, body and buttons each centred

#### Scenario: Without the illustration

- **WHEN** an `EmptyState` is rendered with `showIllustration={false}`
- **THEN** it shows the heading, the body and the actions, centred, and no illustration and no space for one

## REMOVED Requirements

### Requirement: A tabbed page is one block

**Reason**: The tab line now runs the full width and the content has its own limits (#1081).

**Migration**: "The tab bar holds the tabs only" for the line, "Page widths" for the 960 px content.

### Requirement: When the tab bar has no action

**Reason**: Tabs holds the tabs only; there is no tab-bar action (#1081).

**Migration**: "The toolbar row of a list page" says which tab has which action and where.

### Requirement: The tab bar action and narrow screens

**Reason**: The `Tabs` `action` slot and the narrow icon-only action are removed (#1081).

**Migration**: The action is the first item of the toolbar row and keeps its label at every width.

### Requirement: The line under the tabs starts where the table does

**Reason**: The line is the full width and starts on the inset line on every tab (#1081).

**Migration**: "The tab bar holds the tabs only".

### Requirement: A header fill only on a bordered table

**Reason**: One table look for every page table, with a header band (#1081).

**Migration**: "One table look".

### Requirement: The tab bar

**Reason**: The scenario names of the old requirement no longer describe it.

**Migration**: "The tab bar holds the tabs only".

## ADDED Requirements

### Requirement: One table look

Alerts, Reports, Webhooks, Activity, Access tokens and View data SHALL share one table look: a 1 px `border-default` frame with `radius-widget`; the header row (the column labels) a compact band on `surface-sunken` inside the frame; body rows with no fill (hover and selected keep theirs); and no divider under the last row, the frame closes it. The frame's left edge SHALL be on the inset line and the text inside it further in by the cell padding.

#### Scenario: The frame

- **WHEN** Alerts is shown with two alerts in a 1440 px window
- **THEN** the table has a 1 px `border-default` border and `radius-widget` corners, its left border is 40 px from the left edge, the header row is on `surface-sunken`, body rows have no fill, and the last row has no divider

### Requirement: One table look on every page table

The look of "One table look" SHALL apply to each of the six tables by the same design-system rule, not by a rule per screen, and the Revoke button of Access tokens SHALL sit inside the frame.

#### Scenario: Six tables, one look

- **WHEN** Alerts, Reports, Webhooks, Activity, Access tokens and View data are each shown
- **THEN** each has the frame, the header band and no divider under its last row

#### Scenario: Revoke stays inside

- **GIVEN** an admin with a token that can be revoked
- **WHEN** Access tokens is shown in a 1440 px window
- **THEN** the "Revoke <name>" button is inside the right border of the table

### Requirement: Table width

A page table SHALL keep its natural width ("A column is as wide as its content" of `page-table-widths`), at least 560 px (so that the toolbar row fits above it) and at most 960 px, from the inset line. A table narrower than 560 px SHALL give the spare width to the column before ⋯ (or before the last action column), so that ⋯ stays at the right edge of the frame: Secret in Webhooks. The table of View data keeps its fill column and the 1200 px of its page.

#### Scenario: A narrow table

- **GIVEN** a Webhooks table whose columns need 480 px
- **WHEN** it is shown
- **THEN** the frame is 560 px wide, the Secret column takes the spare 80 px and ⋯ is at the right edge of the frame

#### Scenario: A wide table

- **GIVEN** a table whose columns need 1100 px
- **WHEN** it is shown on Reports in a 1920 px window
- **THEN** the frame is 960 px wide and the table scrolls sideways inside it

### Requirement: Framed settings lists

The `SettingsRow` lists of General and Data & privacy SHALL sit in the same frame as "One table look" (1 px `border-default`, `radius-widget`, no header band, no divider under the last row), at most 720 px wide, with the left edge on the inset line. A section heading ("What goes to the model" and its line) SHALL stand above the frame, on the inset line.

#### Scenario: Data and privacy

- **WHEN** `#/settings/data-privacy` is shown in a 1440 px window
- **THEN** the section heading is 40 px from the left edge, the framed list under it starts at 40 px and is at most 720 px wide, and the last row has no divider

### Requirement: The toolbar row of a list page

The toolbar row SHALL hold, from the inset line, in this order: the action, the search and filters, the count (`label`, `text-muted`) and Sort. Nothing is aligned right, and the action keeps its label at every width. A page that lacks an item skips it.

#### Scenario: Reports

- **GIVEN** an admin and three reports
- **WHEN** `#/alerts/reports` is shown
- **THEN** the toolbar row reads "New report" then "3 reports", both from the inset line

### Requirement: Actions and counts per page

The action of a page or tab SHALL be: Reports "New report"; Access tokens (admin) "Create token"; Webhooks (admin, webhooks on) "Add webhook"; Sources (admin) "Add source". Alerts, Activity and Dashboards have none. The count SHALL be: Alerts "5 alerts · 1 triggered · 1 failing"; Reports "3 reports"; Access tokens "5 tokens · 3 active"; Webhooks "2 destinations"; Sources "2 sources". Activity has no count (its filters stay) and Dashboards keeps its own ("dashboards-toolbar").

#### Scenario: Access tokens

- **GIVEN** an admin, five tokens, three of them active
- **WHEN** `#/settings/access-tokens` is shown
- **THEN** the toolbar row reads "Create token" then "5 tokens · 3 active"

#### Scenario: Webhooks off

- **GIVEN** webhooks are off on the server
- **WHEN** an admin opens `#/settings/webhooks`
- **THEN** there is no "Add webhook" and no toolbar row, since there is no table

### Requirement: Counts and narrow toolbar rows

The count SHALL say "1 report" for one item, and a part of zero (no triggered alert, no failing alert) SHALL be left out. Below 640 px the toolbar row SHALL wrap with `space-2` between its items, still from the inset line, and the action SHALL keep its label.

#### Scenario: One and none

- **GIVEN** one alert, not triggered and not failing
- **WHEN** `#/alerts` is shown
- **THEN** the count reads "1 alert"

#### Scenario: A narrow window

- **WHEN** `#/alerts/reports` is shown in a 390 px window with a report
- **THEN** "New report" keeps its label and the count is under it, both from the inset line

### Requirement: Spacing of a list page

From the tab bar to the first row SHALL be `space-7` (32 px), or `space-8` (48 px) to an empty state. From an intro text to the toolbar row SHALL be `space-6` (24 px). From the toolbar row to a table SHALL be `space-3` (12 px) and to a grid of cards `space-6` (24 px). Dashboards, Sources and the Activity filters follow the same values.

#### Scenario: Webhooks

- **GIVEN** an admin, webhooks on and one webhook
- **WHEN** `#/settings/webhooks` is shown
- **THEN** the intro text is 32 px under the tab bar, the toolbar row 24 px under the intro text and the table 12 px under the toolbar row

### Requirement: Page widths

On Monitoring and Settings the tables and settings forms SHALL be at most 960 px wide, from the inset line, and the intro text and the settings lists at most 720 px. 960 SHALL be a limit and never drawn, a local measure in `packages/frontend/src/ui/ui.css`, with no token. Dashboards, Sources and the source page SHALL keep 1200 px.

#### Scenario: Limits

- **WHEN** `#/settings/general` and `#/alerts` are shown in a 2560 px window
- **THEN** the framed list is at most 720 px wide, the table at most 960 px, both from 40 px, and the line under the tabs runs to 2520 px

### Requirement: The tab bar holds the tabs only (1 of 2)

The tab bar of a tabbed page (`Tabs`, Figma `TabBar` 803:10600) SHALL be 48 px high, with 16 px of vertical padding on the tabs, and SHALL hold the tabs only: `Tabs` has no `action` slot and no narrow-screen icon button.

Its bottom line SHALL run from `layout-page-inset` at the left to `layout-page-inset` at the right edge of the window (40 to 1400 at 1440 px, 40 to 2520 at 2560 px), whichever tab is open, so it never moves when the tab changes.

#### Scenario: The line is the same on every tab

- **WHEN** Reports, Webhooks and Activity are each open in a 1440 px window
- **THEN** the line under the tabs runs from 40 px to 1400 px on each, and the text and the indicator of the first tab start at 40 px

#### Scenario: A wide window

- **WHEN** `#/alerts` is shown in a 2560 px window
- **THEN** the line under the tabs runs from 40 px to 2520 px while the table below it is at most 960 px wide

#### Scenario: No action in the tab bar

- **WHEN** Reports, Webhooks (webhooks on, admin) and Access tokens (admin) are each open
- **THEN** the tab bar holds the tabs only, and "New report", "Add webhook" and "Create token" are the first items of the toolbar rows

### Requirement: The tab bar holds the tabs only (2 of 2)

The first tab SHALL have no left padding: its text and its indicator start on the inset line.

Below 640 px the tabs scroll sideways.

#### Scenario: Alerts has no action

- **WHEN** the Alerts tab is open
- **THEN** the tab bar holds the tabs only and no "New alert" is on the page: alerts start from a widget, and `alerts-screens` "no New alert on this page" stands

#### Scenario: Switching tabs keeps the bar

- **WHEN** an admin on Settings goes from Access tokens to Webhooks and then to Activity
- **THEN** the tab bar holds the tabs only on each, always 48 px high, and the one tab stop and the arrow keys are the tabs'

#### Scenario: A narrow screen

- **WHEN** Monitoring is shown in a 400 px window
- **THEN** the tabs scroll sideways and the page has no horizontal scroll

