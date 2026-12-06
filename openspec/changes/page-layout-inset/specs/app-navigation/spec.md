## MODIFIED Requirements

### Requirement: Top bar

The top bar SHALL be a `banner` 56 px high (its bottom line included) on `surface-default` with a 1 px `border-default` bottom line and `layout-page-inset` at its sides (40 px from 1024 px, 24 px from 640 to 1023 px, 16 px below 640 px; the token of "Page inset"). The bar SHALL use the token on every screen, the dashboard canvas included, so that the brand, the links and the account menu do not move between screens; the canvas itself keeps `space-6`. It SHALL show, in this order, the brand (the static P and the text "Paneloom" in `title`), a 32 px gap, the links Dashboards and Sources (and Monitoring for `editor` and `admin`), then, right after the last link and `space-7` (32 px) from the right edge of its `NavItem`, the same gap as brand to links (the `NavItem`'s own padding makes the visible gap from its label larger, as designed), a primary New dashboard button with the `plus` icon for roles `editor` and `admin` on every page, and at the right the theme toggle and the account menu. It SHALL NOT show links to Build, Settings or Access. Each link SHALL be a `NavItem`: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line (the brand's), `text-muted` and `text-default` on hover and when current, the same weight in every state so a link's width does not change. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line on the bar's bottom edge as wide as the link (not a filled pill); Settings SHALL have no line. From 640 px to 719 px the New dashboard button SHALL be icon-only (the `plus` icon), with "New dashboard" as its `aria-label` and as its Tooltip; from 720 px it SHALL show its text as before. With the Alerts count at "99+", the bar SHALL NOT overflow the viewport at 640 px and wider.

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** the bar has Dashboards, Sources, the theme toggle and the account menu, and no New dashboard button

#### Scenario: Active section

- **WHEN** the person is on Sources
- **THEN** a 2 px accent line is under Sources only, on the bar's bottom edge, and on `#/settings/general` no line shows

#### Scenario: An editor

- **WHEN** an `editor` is signed in
- **THEN** the bar also has the New dashboard button, right after the section links and not at the right of the bar, which goes to `#/dashboards/new`; the theme toggle and the account menu are at the right

#### Scenario: A link does not change width

- **WHEN** the pointer enters a link, and when the link becomes current
- **THEN** the link's width is the same in the default, hover and current states

#### Scenario: One line

- **WHEN** the person goes from Dashboards to Sources
- **THEN** exactly one line shows at any moment, and it moves as "Page transitions" says

#### Scenario: New dashboard between 640 and 719 px

- **GIVEN** an editor with "99+" on the Alerts item
- **WHEN** the window is 640, 680 or 719 px wide
- **THEN** New dashboard shows only the `plus` icon, its name is "New dashboard" (`aria-label`, and a Tooltip on hover and focus), and the page has no horizontal scroll

#### Scenario: New dashboard from 720 px

- **WHEN** the window is 720 px wide
- **THEN** New dashboard shows the text "New dashboard" and the page has no horizontal scroll

#### Scenario: The bar uses the page inset

- **WHEN** the bar is measured at 1440, 1024, 1023, 640 and 639 px on Dashboards and on the dashboard canvas
- **THEN** the left edge of the brand is 40, 40, 24, 24 and 16 px from the window edge, the same on both screens, and the right edge of the account menu is the same distance from the right edge

### Requirement: Theme toggle

The theme toggle SHALL be an icon button at the right of the bar, before the account menu, showing a moon in the light theme and a sun in the dark theme, with a tooltip and an `aria-label` that name its action ("Switch to dark theme" or "Switch to light theme"). It SHALL have a hover gesture for the icon it shows (the rays of the sun turn slightly, the moon rocks a little) and the turn of the incoming icon on press, and SHALL follow the toggle rule of `controls`: the incoming icon does not play its hover gesture while the pointer or focus is still on the button. Pressing it SHALL store Light or Dark in the browser. Until it is pressed the theme SHALL follow `prefers-color-scheme`. Settings -> General SHALL offer System, Light and Dark. A browser that blocks storage SHALL still switch the theme for the page's life.

#### Scenario: First visit

- **WHEN** a browser prefers dark and has no stored choice
- **THEN** the app is dark and the toggle offers "Switch to light theme"

#### Scenario: Back to System

- **WHEN** the person chose Dark with the toggle and then selects System in Settings -> General
- **THEN** the stored choice is cleared and the theme follows `prefers-color-scheme` again

#### Scenario: Storage blocked

- **WHEN** reading or writing storage throws
- **THEN** the toggle still works and nothing is shown as an error

#### Scenario: Hover, press, hover again

- **WHEN** the pointer enters the toggle, the toggle is pressed, and the pointer stays
- **THEN** the shown icon's gesture plays on the enter, the new icon turns in on the press and plays no hover gesture, and after the pointer leaves and enters again the new icon's gesture plays


### Requirement: Settings tabs

Settings SHALL be one screen with the tabs "General settings", "Data & privacy" and "Access tokens", using the design-system tabs pattern (arrow keys between tabs, one tab stop). The Access tokens tab SHALL be present for `admin` only and hold what the Access screen holds. The active tab SHALL be in the hash; the first tab's route stays `#/settings/general`. The tabs SHALL be in the tab bar of "List page layout" and "The tab bar": directly under the top bar, its first tab on the left text line of the page ("Page inset"), its bottom line as wide as the block of "A tabbed page is one block". There SHALL be no visible page title: the label "General settings" names the section, and it stays visible in the tab bar whichever tab is open. The tab's main action, where it has one, SHALL be at the right of the tab bar ("The tab bar"). The content of the open tab SHALL start `space-7` (32 px) under the tab bar.

#### Scenario: Switching tabs

- **WHEN** an admin selects Access tokens
- **THEN** the address is `#/settings/access-tokens` and a reload shows the same tab

#### Scenario: The Settings tab bar

- **WHEN** an admin opens `#/settings/webhooks` in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line is as wide as the block (the table of the Webhooks tab, at least 720 and at most 1200 px) and not 1920 px, the text of the "General settings" tab is 40 px from the left edge of the window, and the Webhooks tab's content starts 32 px under the tab bar

#### Scenario: The first tab's name

- **WHEN** a person opens `#/settings/general`
- **THEN** the selected tab reads "General settings", and no tab reads "General" alone


### Requirement: List page layout

The list pages Dashboards, Sources and Monitoring SHALL be laid out in these rows, top to bottom, from `layout-page-inset` at the left, at most `layout-max-page` wide and not centred ("Page inset"):

1. The top bar (`AppNav`).
2. The tab bar, only on a page that has sub-pages (Monitoring: Alerts | Reports). It SHALL sit directly under the top bar and use the design-system `Tabs`, 48 px high, and hold the tab's main action at its right ("The tab bar"); its bottom line SHALL span the block of "A tabbed page is one block", not the window, and its first tab's text SHALL be on the text line of the page.
3. The toolbar row, the first row of the content, only on a page or tab that has filters (the Activity tab) or, on Sources, the action "Add source" for an admin, and only when the list has at least one item: at its left the filters (Activity: on the left, above the table), at its right the action of Sources ("Add source", at the right edge of the card grid; Sources has no tab bar). Filters are not an action, so they do not move to the tab bar, and "Add source" is not in `AppNav`. A tab of Monitoring or Settings has no toolbar row for its action: that action is in the tab bar ("The tab bar"). Dashboards and the Alerts tab have no action ("New dashboard" is a global action of the top bar, and alerts start from a widget), so they have no toolbar row.
4. The content: the list, the form or the empty state. With an empty list there SHALL be no toolbar row, the tab bar SHALL show no action, and the action SHALL be in the empty state only, nowhere else on the page.

None of these pages SHALL show a visible page title, empty or not. Each SHALL keep one `h1`, visually hidden (in the accessibility tree, not drawn), that takes focus after a navigation as "Page header" says: "Dashboards", "Sources" and "Monitoring". The current item of the top bar tells where the person is. "New dashboard" stays in the top bar as a global action.

From the top bar, or from the tab bar where there is one, to the first row SHALL be `space-7` (32 px) when the page or tab shows a list or an intro text and `space-8` (48 px) when it shows an empty state. An intro text of a tab (Webhooks, Access tokens) stays as a block above the table, as the first row, with the table `space-4` under it. From the toolbar row to the list SHALL be `space-4` (16 px).

Settings SHALL use the top bar and the tab bar of these rows in the same way, with no visible page title and the visually hidden `h1` "Settings" ("Settings tabs"). The content of each Settings tab is as its own requirement says; this requirement gives it no toolbar row for an action (the Activity tab's filters excepted). The dashboard page and View data keep their header (the link to the parent, the name, the meta row and the actions): it is content, not a page title.

#### Scenario: Sources with sources, for an admin

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** no page title is drawn, the page starts 40 px from the left edge and is not centred, `getByRole("heading", { level: 1 })` is "Sources" and is visually hidden, the toolbar row is 32 px under the top bar with "Add source" at its right, at the right edge of the card grid, and the grid of cards starts 16 px under the toolbar row

#### Scenario: Sources for an editor

- **GIVEN** an editor and two sources
- **WHEN** `#/sources` is shown
- **THEN** there is no toolbar row and the grid of cards starts 32 px under the top bar

#### Scenario: Dashboards

- **WHEN** an editor opens Dashboards with three dashboards
- **THEN** no page title and no toolbar row are drawn, the first row of cards is 32 px under the top bar, and New dashboard is in the top bar only

#### Scenario: An empty Reports tab

- **GIVEN** the caller sees no report
- **WHEN** `#/alerts/reports` is shown
- **THEN** there is no toolbar row, the tab bar shows no action, the empty state is 48 px under the tab bar, and "New report" is on the page exactly once, in the empty state

#### Scenario: Reports with a report

- **GIVEN** the caller sees one report
- **WHEN** `#/alerts/reports` is shown
- **THEN** there is no toolbar row, "New report" is at the right of the tab bar, the table starts 32 px under the tab bar, and "New report" is on the page exactly once

#### Scenario: The Alerts tab has no action

- **GIVEN** the caller sees two alerts
- **WHEN** `#/alerts` is shown
- **THEN** there is no toolbar row, the tab bar shows no action and no button is outside the rows, and the table starts 32 px under the tab bar

#### Scenario: The tab bar

- **WHEN** `#/alerts` is shown in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line is as wide as the table's block (at most 1200 px) and not 1920 px, and the text of the "Alerts" tab is 40 px from the left edge of the window

#### Scenario: Focus after a navigation

- **WHEN** the person follows the Monitoring item of the top bar
- **THEN** the visually hidden `h1` "Monitoring" has focus

#### Scenario: Settings is unchanged

- **WHEN** an admin opens `#/settings/general`
- **THEN** the content of the tab is as before, with no action in the tab bar; no title "Settings" is drawn, `getByRole("heading", { level: 1 })` is "Settings" and is visually hidden, and the tabs are in the tab bar under the top bar


## ADDED Requirements

### Requirement: Page inset

The list pages (Dashboards, Sources, Monitoring, Settings and the source page) SHALL start `layout-page-inset` from the left edge of the window, at most `layout-max-page` (1200 px) wide, not centred. The top bar uses the same inset ("Top bar"); the dashboard canvas keeps `space-6` around it.

#### Scenario: Left-aligned

- **WHEN** Sources is shown in a 1920 px window
- **THEN** the page starts 40 px from the left edge, is at most 1200 px wide, and is not centred

#### Scenario: The canvas

- **WHEN** a dashboard is open in a 1440 px window
- **THEN** the canvas has `space-6` around it and the bar's brand is still 40 px from the left edge

### Requirement: All text sits on one line

All text of a list page SHALL sit on one line, `layout-page-inset` from the left edge: intro text, first table column, settings row labels, the first tab. Borderless rows with their own 12 px inner padding (table rows of Alerts, Reports, Webhooks and Activity, `SettingsRow`) and the tabs SHALL take a `-12px` inline margin. Bordered things (the View data and Access tokens tables, `Select`, `Notice`) SHALL put their border on the line.

#### Scenario: Text on one line

- **WHEN** Webhooks is shown in a 1440 px window with one row
- **THEN** the brand, the first tab, the intro line and the Destination text of the row are all 40 px from the left edge, while the row's divider and hover background start 12 px to the left of it, and the tab indicator sticks out 12 px likewise

#### Scenario: A bordered table

- **WHEN** View data is shown with its table
- **THEN** the left border of the table is 40 px from the left edge, and its text is further in by the table's own padding

#### Scenario: Settings

- **WHEN** `#/settings/general` is shown in a 1440 px window
- **THEN** the label of the first `SettingsRow` and the "General settings" tab text are 40 px from the left edge, and the row's divider sticks out 12 px to the left

#### Scenario: No scroll at the narrowest

- **WHEN** a list page is shown in a 320 px window
- **THEN** the inset is 16 px, the 12 px bleed stays inside the window, and the page has no horizontal scroll

### Requirement: A tabbed page is one block

On Monitoring and Settings the tab bar and the content under it SHALL be one block, as wide as its content (the table), at least `layout-max-readable` (720 px) and at most `layout-max-page` (1200 px). The line under the tabs SHALL span the block, not the window. A tab with a fill column (Activity, the Event column) SHALL make the block 1200 px.

#### Scenario: A table narrower than 720

- **WHEN** a tab's table is 600 px wide in a 1440 px window
- **THEN** the block and the line under the tabs are 720 px wide

#### Scenario: A table wider than 1200

- **WHEN** a tab's table would be 1500 px wide in a 1920 px window
- **THEN** the block and the line under the tabs are 1200 px wide

#### Scenario: Between

- **WHEN** a tab's table is 900 px wide
- **THEN** the line under the tabs is 900 px wide, from the same left point

#### Scenario: Activity

- **WHEN** `#/settings/activity` is shown in a 1440 px window
- **THEN** the block and the line under the tabs are 1200 px wide

### Requirement: The tab bar

The tab bar of a tabbed page (`Tabs`, Figma `TabBar` 803:10600) SHALL be 48 px high, with 16 px of vertical padding on the tabs. It SHALL hold the main action of the open tab at the right edge of the block: a secondary `Button`, size `m`, with the `plus` icon. The action SHALL change with the selected tab.

#### Scenario: The action per tab

- **WHEN** Reports, Webhooks (webhooks on, admin) and Access tokens (admin) are each open
- **THEN** the tab bar shows "New report", "Add webhook" and "Create token" respectively, each a secondary `m` button with a `plus` icon at the right edge of the block

#### Scenario: The action follows the tab

- **WHEN** an admin on Settings goes from Access tokens to Webhooks and then to Activity
- **THEN** the tab bar shows "Create token", then "Add webhook", then no action, always 48 px high

#### Scenario: Alerts

- **WHEN** the Alerts tab is open
- **THEN** the tab bar has no action and no "New alert" is on the page: alerts start from a widget, and `alerts-screens` "no New alert on this page" stands

### Requirement: When the tab bar has no action

The tab bar SHALL show no action on the Alerts tab, General settings, Data & privacy and Activity; while the list of the tab is empty (the `EmptyState` has the one action); and on Webhooks when webhooks are off on the server. A role that may not use the action SHALL NOT see it.

#### Scenario: No action

- **WHEN** General settings, Data & privacy, Activity, and Webhooks with webhooks off are each shown
- **THEN** the tab bar holds the tabs only

#### Scenario: Alerts has no action

- **WHEN** an editor opens `#/alerts`
- **THEN** the tab bar holds the tabs only

#### Scenario: Empty list

- **GIVEN** the caller sees no report
- **WHEN** `#/alerts/reports` is shown
- **THEN** the tab bar has no action and "New report" is in the empty state, once

#### Scenario: Reports with a report

- **GIVEN** the caller sees one report
- **WHEN** `#/alerts/reports` is shown
- **THEN** "New report" is at the right edge of the tab bar and no toolbar row is drawn

### Requirement: The tab bar action and narrow screens

`Tabs` SHALL take an optional `action` node drawn after the `tablist`, outside it, so that the arrow keys and the one tab stop are unchanged. Below 640 px the tabs SHALL scroll sideways and the action SHALL become an icon button (the `plus` icon only) with its label as a Tooltip and as its accessible name. The narrow-screen frame is drawn ("Settings · Access tokens · narrow · Light · 390", the designer, #855): the action below 640 px is a 32 px square secondary button (the same weight as the wide one, not ghost) with the plus icon.

#### Scenario: The action is not a tab

- **WHEN** focus is on the last tab and ArrowRight is pressed
- **THEN** focus wraps to the first tab and not to the action; Tab moves focus from the selected tab to the action

#### Scenario: A narrow screen

- **WHEN** Monitoring is shown in a 400 px window on the Reports tab
- **THEN** the tabs scroll sideways, the action is an icon button named "New report" (`aria-label`, and a Tooltip on hover and focus), and the page has no horizontal scroll

### Requirement: The top bar gap before New dashboard

The gap from the right edge of the last `NavItem` to "New dashboard" SHALL be `space-7` (32 px), the same as brand to links (Figma `AppNav` 415:4362).

#### Scenario: The gap

- **WHEN** an editor opens Dashboards in a 1440 px window
- **THEN** the left edge of "New dashboard" is 32 px from the right edge of the Monitoring `NavItem`, and 32 px is also the gap from the brand to the first link

### Requirement: Toolbar rows that stay

On Sources, "Add source" SHALL stay in a toolbar row, on the right, at the right edge of the card grid. The Activity filters SHALL stay in a toolbar row on the left, above the table. Neither SHALL move to the tab bar or to `AppNav`.

#### Scenario: Add source

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** "Add source" is in the toolbar row at the right edge of the grid of cards, and `AppNav` has only "New dashboard" as an action

#### Scenario: Activity filters

- **WHEN** an admin opens `#/settings/activity`
- **THEN** the filters are at the left of the toolbar row above the table, and the tab bar holds the tabs only

### Requirement: The empty state is centred in its block

An `EmptyState` SHALL be centred in its block, not in the window. On a tabbed page the block is the area under the tabs (at least `layout-max-readable`, 720 px, at most 1200 px). On Dashboards and Sources it is the content area, from the `layout-page-inset` line, at most `layout-max-page` (1200 px) wide.

#### Scenario: Empty Reports tab

- **GIVEN** no report and a 1440 px window
- **WHEN** `#/alerts/reports` is shown
- **THEN** the empty state is centred horizontally in the block under the tabs (720 px or more wide), not in the window

#### Scenario: Empty Dashboards on a wide window

- **GIVEN** no dashboard and a 1920 px window
- **WHEN** `#/dashboards` is shown
- **THEN** the empty state is centred in the 1200 px content area that starts 40 px from the left edge, not in the window

#### Scenario: Empty Sources

- **GIVEN** no source and an admin in a 1440 px window
- **WHEN** `#/sources` is shown
- **THEN** the empty state is centred in the content area from the inset line, 1200 px at most
