## MODIFIED Requirements

### Requirement: Dashboard page header

The dashboard page SHALL have the nested page header of "Page header": a link back above the title (the `chevron-left` icon and "Dashboards", `control` and `text-muted`), the title, at the right of the title a pencil button named "Rename dashboard" and a ⋯ menu button named "Dashboard actions", and under it the meta row (source name, widget count, update time) in `label` and `text-subtle`. When the caller's `level` on the dashboard is `view` (`access.level` of the dashboard view) and their role is `editor` or `admin` (a grant limits a role that could edit), the meta row SHALL end with " · You can view this dashboard but not edit it" (see "A view-only dashboard" of `access-screens`). On a draft (see "A new dashboard is a draft until its first request") the header SHALL show no ⋯ button, and the title SHALL be the draft's editable title field; the ⋯ button SHALL appear once the dashboard is stored. The pencil button SHALL be an `IconButton` with the `pencil` icon (`PencilIcon`, with its hover gesture), the accessible name and tooltip "Rename dashboard", always visible (not only on hover or focus, so that it works on touch), and present only where Rename is present (below). It SHALL turn the title into a text field, the same field that Rename opens: the whole text selected and focused, the title's limit, the accessible name "Dashboard title". Enter SHALL save, and so SHALL leaving the field (blur); Escape SHALL cancel and restore the previous title; an empty or whitespace-only value, and a value equal to the title, SHALL save nothing and keep the previous title. Saving SHALL be Rename's save, below. While the field is open the pencil button SHALL be hidden and, when the field closes, focus SHALL return to the title. When the title is wider than the space it has, it SHALL be cut with an ellipsis on one line and the pencil button and the ⋯ button SHALL stay visible at its right. The menu SHALL hold three groups, in order, with a divider between two groups that both have an item (the Designer's order of 2026-11-24, issue #586): Copy link, Copy for AI, Share… and Email report…; then Rename, Duplicate and Version history; then Delete dashboard (danger tone, last). Rename, Duplicate, Email report… and Delete dashboard SHALL be present for `editor` and `admin` only; an action the role may not use SHALL be absent. Rename, the pencil button, Email report… and Delete dashboard SHALL also be absent when the dashboard's `level` for the caller is below `edit` (a view-only dashboard: each of them needs `edit` on the server); a dashboard with no `level` follows the role alone. Share… SHALL be present only for a person's session (`GET /session` `actor.kind` is `user`) whose `level` on the dashboard is `manage` (the owner, a `manage` grantee, an admin); it is absent in `token` mode, for an API token, and for a dashboard with no `level`. Share… SHALL open the Share dialog of `access-screens`. On a draft the pencil button SHALL follow the role alone (the caller creates the dashboard). Rename SHALL open the title field of the header, the one the pencil button opens (it is a second route to the same field, not a second field), and SHALL save the new title as a new version of the same dashboard. Duplicate SHALL create a new dashboard with the same source and content, titled "<title> (copy)", and open it. Copy link SHALL copy the dashboard's address. Email report… SHALL open the report dialog of `alerts-screens` for a new report with this dashboard chosen. Delete SHALL ask for confirmation as the Dashboards page does today.

#### Scenario: A viewer

- **WHEN** a `viewer` opens the menu
- **THEN** it holds, in order, Copy link and Copy for AI, a divider, and Version history, and no Rename, Duplicate, Share…, Email report… or Delete, and the meta row has no view-only note

#### Scenario: An editor

- **WHEN** an `editor` whose `level` on the dashboard is `edit` opens the menu
- **THEN** it holds, in order, Copy link, Copy for AI, Email report…, a divider, Rename, Duplicate, Version history, a divider, and Delete dashboard, and no Share…

#### Scenario: A manager

- **WHEN** a person signed in with OIDC as `editor` opens the menu of a dashboard they own (`level` `manage`)
- **THEN** it holds, in order, Copy link, Copy for AI, Share…, Email report…, a divider, Rename, Duplicate, Version history, a divider, and Delete dashboard (Figma 503:12673 light, 503:12761 dark, with the Designer's order of issue #586)

#### Scenario: An editor with view

- **WHEN** an `editor` whose `level` on the dashboard is `view` opens the menu
- **THEN** it holds, in order, Copy link, Copy for AI, a divider, Duplicate and Version history, and no Rename, Share…, Email report…, second divider or Delete dashboard, and the meta row ends with " · You can view this dashboard but not edit it"

#### Scenario: Token mode

- **WHEN** the static token (`admin`) opens the menu
- **THEN** it has no Share…

#### Scenario: Email report

- **WHEN** an editor chooses Email report… on "Shop sales"
- **THEN** the report dialog "Email report" opens with "Shop sales" chosen in Dashboard

#### Scenario: Duplicate

- **WHEN** an editor chooses Duplicate on "Shop sales"
- **THEN** a new dashboard "Shop sales (copy)" exists on the same source with the same widgets, and the app opens it

#### Scenario: The header's rows

- **WHEN** the dashboard "Sales overview" is open
- **THEN** the header shows, top to bottom, the link "Dashboards" with a chevron, the title with the pencil button and the ⋯ button at its right, and "Sales CRM · 7 widgets · Updated now"

#### Scenario: A draft's header

- **WHEN** an editor opens `#/dashboards/new`
- **THEN** the header has no button named "Dashboard actions", and the title is an empty text field with the placeholder "Untitled dashboard"

#### Scenario: The pencil is always visible

- **WHEN** an editor opens the dashboard "Shop sales" and the pointer is not over the title
- **THEN** the button "Rename dashboard" with the pencil icon is visible at the right of the title, and it is visible on a device with no hover

#### Scenario: Rename from the pencil

- **WHEN** an editor presses the pencil button, the field shows "Shop sales" with all of it selected, the editor types "Sales" and presses Enter
- **THEN** a new version of the same dashboard is saved with the title "Sales", the field closes, the title shows "Sales" and focus is on the title

#### Scenario: Leaving the field saves

- **WHEN** the editor opens the field, types "Sales" and moves focus elsewhere
- **THEN** the title is saved as "Sales"

#### Scenario: Escape cancels

- **WHEN** the editor opens the field, types "Sales" and presses Escape
- **THEN** nothing is saved and the title is again "Shop sales"

#### Scenario: An empty value

- **WHEN** the editor opens the field, deletes all the text and presses Enter or leaves the field
- **THEN** nothing is saved and the title is again "Shop sales"

#### Scenario: Rename in the menu is the same field

- **WHEN** an editor chooses Rename in the ⋯ menu
- **THEN** the same title field of the header opens, with all the text selected, and it behaves as above

#### Scenario: A narrow header

- **GIVEN** a title longer than the header is wide
- **WHEN** the dashboard page is shown
- **THEN** the title is on one line with an ellipsis, and the pencil button and the ⋯ button are visible and not cut

#### Scenario: A viewer has no pencil

- **WHEN** a `viewer` opens a dashboard, or an editor opens a dashboard whose `level` for them is `view`
- **THEN** the header has no button named "Rename dashboard" and the menu has no Rename; the editor's meta row ends with " · You can view this dashboard but not edit it", the viewer's has no such note

#### Scenario: Name and tooltip

- **WHEN** an editor hovers or focuses the pencil button
- **THEN** its accessible name is "Rename dashboard" and its tooltip says "Rename dashboard"

#### Scenario: The pencil on a draft

- **WHEN** an editor presses the pencil button on a draft
- **THEN** the draft's title field takes focus with its text selected, nothing is saved or sent, and the title typed there is stored with the first request as for a draft

#### Scenario: The menu after the first request

- **WHEN** the first request of a draft has stored the dashboard
- **THEN** the header shows the ⋯ button "Dashboard actions" with the menu of the editor

### Requirement: Dashboards page

The Dashboards page SHALL show a page header (top level, title "Dashboards", no page action) and, `space-6` under it, a grid of dashboard cards (the grid of "Page frame and grid"). A card SHALL be its layout thumbnail with no frame around it, and under it, `space-3` below, a name row 28 px high with the title in `title` (one line, an ellipsis when it is long) and, at the right, the ⋯ menu button, then one meta line in `label` and `text-subtle`: the source's name, the widget count and the update time ("Shop orders · 4 widgets · Updated 1 h ago"); a dashboard with no widget says "No widgets yet" in place of the count. A dashboard whose row has `restricted: true` SHALL start its meta line with the `lock` icon (12 px, `text-subtle`, `aria-hidden`, `space-1` before the text) and "Restricted · " ("Restricted · Sales CRM · 4 widgets · Updated 2 h ago"); the word is text, so it is read and copied with the line, and the line keeps one line with an ellipsis at its end. `DashboardCard` SHALL take the boolean `restricted` for this. The card SHALL link to the dashboard (the title is the link, stretched over the thumbnail and the text). The thumbnail SHALL be the `LayoutThumbnail` of "Layout thumbnail": 16:10, the layout drawn as a schematic, no title, query or data, hidden from assistive technology. On hover and on keyboard focus the card SHALL behave as "One hover language for cards" says, and with a mouse its thumbnail SHALL tilt as "Dashboard card tilt" says; the card SHALL NOT lift. The card's ⋯ menu button SHALL show on hover and on focus within the card (always where there is no hover) and SHALL be a sibling of the link, not inside it. The list endpoint SHALL return each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be present only for the roles that may use them (`editor`, `admin`) and, when the row carries `level`, only when it is `edit` or `manage`; a row with no `level` (an older server) follows the role alone. Duplicate follows the role alone: a person who has `use` on the source and the editor role may duplicate a dashboard they only `view`, which creates their own new dashboard from data they can already see. A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, and the card has no border of its own

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" and the one line "Sales CRM · 4 widgets · Updated 1 h ago"

#### Scenario: A restricted dashboard (Figma 593:22146 light, 593:22321 dark)

- **WHEN** the row of "Sales pipeline" on "Sales CRM" has `restricted: true`, 4 widgets, and was updated 2 hours ago
- **THEN** its meta line shows the lock icon, then "Restricted · Sales CRM · 4 widgets · Updated 2 h ago", and an open dashboard's line has no lock and no "Restricted"

#### Scenario: Hover and focus

- **WHEN** the pointer is over a card, and when a card's link has keyboard focus
- **THEN** the thumbnail has `border-strong` and `shadow-popover` on hover, and `focus-ring-canvas` on focus, and the ⋯ button is visible in both; the card does not move up

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: An empty dashboard

- **WHEN** a dashboard has no widget
- **THEN** its thumbnail is the dashed `empty` variant with "No widgets yet" and its meta line reads "<source> · No widgets yet · Updated <time>"

#### Scenario: No sources

- **WHEN** there are no sources and the person is an editor
- **THEN** the page shows "Add your data" and a button "Add your data" that goes to `#/sources`, and no card

#### Scenario: No dashboards

- **WHEN** there are no dashboards and a source exists and the person is an editor
- **THEN** the page shows "Build your first dashboard" with the New dashboard button

#### Scenario: Empty

- **WHEN** there are no dashboards and the person is a `viewer`
- **THEN** the page says there are none and offers no button

#### Scenario: A card of a view-only row

- **GIVEN** an editor and a row whose `level` is `view`
- **WHEN** the editor opens that card's menu
- **THEN** it holds Duplicate and Copy link and no Rename, divider or Delete dashboard
