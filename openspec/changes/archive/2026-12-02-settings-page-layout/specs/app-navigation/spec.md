## MODIFIED Requirements

### Requirement: Settings tabs

Settings SHALL be one screen with the tabs "General settings", "Data & privacy" and "Access tokens", using the design-system tabs pattern (arrow keys between tabs, one tab stop). The Access tokens tab SHALL be present for `admin` only and hold what the Access screen holds. The active tab SHALL be in the hash; the first tab's route stays `#/settings/general`. The tabs SHALL be in the tab bar of "List page layout": directly under the top bar, its bottom line across the full width of the window, its first tab on the left edge of the 1200 px page content. There SHALL be no visible page title: the label "General settings" names the section, and it stays visible in the tab bar whichever tab is open. The content of the open tab SHALL start `space-7` (32 px) under the tab bar.

#### Scenario: Switching tabs

- **WHEN** an admin selects Access tokens
- **THEN** the address is `#/settings/access-tokens` and a reload shows the same tab

#### Scenario: The Settings tab bar

- **WHEN** an admin opens `#/settings/webhooks` in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line is 1920 px wide, the left edge of the "General settings" tab is the left edge of the 1200 px page content, and the Webhooks tab's content starts 32 px under the tab bar

#### Scenario: The first tab's name

- **WHEN** a person opens `#/settings/general`
- **THEN** the selected tab reads "General settings", and no tab reads "General" alone

### Requirement: Page header

Every page SHALL have a page header whose title is the page's `h1`. On the list pages of "List page layout" (Dashboards, Sources, Monitoring) and on Settings the header SHALL NOT be drawn: the `h1` is visually hidden, and the page's action is in the toolbar row or in the empty state as that requirement says. Settings has no page action; its `h1` is "Settings" and its tabs are in the tab bar ("Settings tabs"). A visible title SHALL be set in the `page-title` style (24/32 px, weight 500, letter spacing -1%; the token is pending the token export, see `theme-tokens`). A nested page (the dashboard page and View data) SHALL show a link to its parent above the title (the `chevron-left` icon and the parent's name, 2 px apart, `control` and `text-muted`), the title row with the ⋯ menu button (28 px) at its right, and under the title a meta row in `label` and `text-subtle`, 4 px between the rows. The ⋯ button SHALL be drawn only when the page has actions. After a navigation the `h1` SHALL still take focus and the link to the parent SHALL go to the parent's route.

#### Scenario: A top-level page

- **WHEN** an admin opens Sources with at least one source
- **THEN** no title is drawn, the `h1` "Sources" is visually hidden, and "Add source" is at the right of the toolbar row; on `#/settings/general` no title is drawn either, and the `h1` "Settings" is visually hidden

#### Scenario: A nested page

- **WHEN** a person opens View data of a source
- **THEN** the header has the link "Sources" with a chevron, the title (the source's name) and a meta row, and no ⋯ button because the page has no action

#### Scenario: Focus

- **WHEN** the person follows the link "Dashboards" of a dashboard page
- **THEN** the Dashboards page's `h1` has focus

### Requirement: List page layout

The list pages Dashboards, Sources and Monitoring SHALL be laid out in these rows, top to bottom:

1. The top bar (`AppNav`).
2. The tab bar, only on a page that has sub-pages (Monitoring: Alerts | Reports). It SHALL sit directly under the top bar and use the design-system `Tabs`; its bottom line SHALL run the full width of the window, and its first tab SHALL line up with the left edge of the page content (the 1200 px cap of `app-shell` "Page frame and grid").
3. The toolbar row, the first row of the content, only when the list of the page or tab has at least one item and the row has something to hold: at its left the search and filters of the page (none today), at its right the action of the page or tab ("Add source" on Sources for an admin, "New report" on Reports). Dashboards and the Alerts tab have no action ("New dashboard" is a global action of the top bar, and alerts start from a widget), so they have no toolbar row.
4. The content: the list, the form or the empty state. With an empty list there SHALL be no toolbar row, and the action SHALL be in the empty state only, nowhere else on the page.

None of these pages SHALL show a visible page title, empty or not. Each SHALL keep one `h1`, visually hidden (in the accessibility tree, not drawn), that takes focus after a navigation as "Page header" says: "Dashboards", "Sources" and "Monitoring". The current item of the top bar tells where the person is. "New dashboard" stays in the top bar as a global action.

From the top bar, or from the tab bar where there is one, to the first row SHALL be `space-7` (32 px) when the page or tab shows a list and `space-8` (48 px) when it shows an empty state. From the toolbar row to the list SHALL be `space-4` (16 px).

Settings SHALL use the top bar and the tab bar of these rows in the same way, with no visible page title and the visually hidden `h1` "Settings" ("Settings tabs"). The content of each Settings tab is as its own requirement says; this requirement gives it no toolbar row. The dashboard page and View data keep their header (the link to the parent, the name, the meta row and the actions): it is content, not a page title.

#### Scenario: Sources with sources, for an admin

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** no page title is drawn, `getByRole("heading", { level: 1 })` is "Sources" and is visually hidden, the toolbar row is 32 px under the top bar with "Add source" at its right, and the grid of cards starts 16 px under the toolbar row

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
- **THEN** there is no toolbar row, the empty state is 48 px under the tab bar, and "New report" is on the page exactly once, in the empty state

#### Scenario: Reports with a report

- **GIVEN** the caller sees one report
- **WHEN** `#/alerts/reports` is shown
- **THEN** the toolbar row is 32 px under the tab bar with "New report" at its right, the table starts 16 px under it, and "New report" is on the page exactly once

#### Scenario: The Alerts tab has no action

- **GIVEN** the caller sees two alerts
- **WHEN** `#/alerts` is shown
- **THEN** there is no toolbar row and no button outside the rows, and the table starts 32 px under the tab bar

#### Scenario: The tab bar

- **WHEN** `#/alerts` is shown in a 1920 px window
- **THEN** the tab bar is directly under the top bar, its bottom line is 1920 px wide, and the left edge of the "Alerts" tab is the left edge of the 1200 px page content

#### Scenario: Focus after a navigation

- **WHEN** the person follows the Monitoring item of the top bar
- **THEN** the visually hidden `h1` "Monitoring" has focus

#### Scenario: Settings is unchanged

- **WHEN** an admin opens `#/settings/general`
- **THEN** the content of the tab is as before; no title "Settings" is drawn, `getByRole("heading", { level: 1 })` is "Settings" and is visually hidden, and the tabs are in the tab bar under the top bar
