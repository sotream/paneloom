## MODIFIED Requirements

### Requirement: Dashboard page header

The dashboard page SHALL have the nested page header of "Page header": a link back above the title (the `chevron-left` icon and "Dashboards", `control` and `text-muted`), the title, 8 px (`space-2`) after the end of the title a pencil button named "Rename dashboard", at the far right of the title row a ⋯ menu button named "Dashboard actions", and under it the meta row (source name, widget count, update time) in `label` and `text-subtle`. The meta row is the only place that names the dashboard's source (the Ask AI composer does not, `chat-panel` "Message box"). The source's name in it ("Helpdesk · 2 widgets · …") SHALL be a link to that source's View data page (`#/sources/<id>`), underlined on hover and on keyboard focus (not at rest), in the colour of the row; for a person who cannot open that page (the source is not in the sources they can see: `GET /api/v1/sources` lists only those they have `use` on or that are open) it SHALL be plain text. The link's accessible name SHALL be the source's name, the same as its visible text (not "View data of <source>"). On the start screen (`dashboard-start-screen`, "When the start screen shows") the header SHALL show no meta row; it appears with the first request. When the caller's `level` on the dashboard is `view` (`access.level` of the dashboard view) and their role is `editor` or `admin` (a grant limits a role that could edit), the meta row SHALL end with " · You can view this dashboard but not edit it" (see "A view-only dashboard" of `access-screens`). On a draft (see "A new dashboard is a draft until its first request") the header SHALL show no ⋯ button and no back link, and the title SHALL be text like any title: the typed title, or "Untitled dashboard" in `text-subtle` while none is typed; the ⋯ button SHALL appear once the dashboard is stored. The pencil button SHALL be an `IconButton` with the `pencil` icon (`PencilIcon`, with its hover gesture), the accessible name and tooltip "Rename dashboard", always visible (not only on hover or focus, so that it works on touch), and present only where Rename is present (below). It SHALL turn the title into a text field, the same field that Rename opens; a click on the title itself SHALL open the same field wherever the pencil button is present (the pencil stays the way to it by keyboard and on touch, and the title is not a button or a tab stop): the whole text selected and focused, the title's limit, the accessible name "Dashboard title". Enter SHALL save, and so SHALL leaving the field (blur); Escape SHALL cancel and restore the previous title; an empty or whitespace-only value, and a value equal to the title, SHALL save nothing and keep the previous title. Saving SHALL be Rename's save, below. While the field is open the pencil button SHALL be hidden and, when the field closes, focus SHALL return to the title. The title SHALL take only the width of its text, so the pencil button sits 8 px after the last character; when the title is wider than the space it has, it SHALL be cut with an ellipsis on one line and the pencil button (right after the cut title) and the ⋯ button (at the far right) SHALL stay visible. The menu SHALL hold three groups, in order, with a divider between two groups that both have an item (the Designer's order of 2026-11-24, issue #586): Copy link, Copy for AI, Share… and Email report…; then Rename, Duplicate and Version history; then Delete dashboard (danger tone, last). Rename, Duplicate, Email report… and Delete dashboard SHALL be present for `editor` and `admin` only; an action the role may not use SHALL be absent. Rename, the pencil button, Email report… and Delete dashboard SHALL also be absent when the dashboard's `level` for the caller is below `edit` (a view-only dashboard: each of them needs `edit` on the server); a dashboard with no `level` follows the role alone. Share… SHALL be present only for a person's session (`GET /session` `actor.kind` is `user`) whose `level` on the dashboard is `manage` (the owner, a `manage` grantee, an admin); it is absent in `token` mode, for an API token, and for a dashboard with no `level`. Share… SHALL open the Share dialog of `access-screens`. On a draft the pencil button SHALL follow the role alone (the caller creates the dashboard); on a draft the field opens with the typed title, or empty with the placeholder "Untitled dashboard", and Enter, leaving the field or Escape close it and save nothing (the title is kept in the tab's memory until the first request stores it). Rename SHALL open the title field of the header, the one the pencil button opens (it is a second route to the same field, not a second field), and SHALL save the new title as a new version of the same dashboard. Duplicate SHALL create a new dashboard with the same source and content, titled "<title> (copy)", and open it. Copy link SHALL copy the dashboard's address. Email report… SHALL open the report dialog of `alerts-screens` for a new report with this dashboard chosen. Delete SHALL ask for confirmation as the Dashboards page does today.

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
- **THEN** the header shows, top to bottom, the link "Dashboards" with a chevron, the title with the pencil button 8 px after its last character and the ⋯ button at the far right of the row, and "Sales CRM · 7 widgets · Updated now"

#### Scenario: A draft's header

- **WHEN** an editor opens `#/dashboards/new`
- **THEN** the header has no button named "Dashboard actions" and no meta row, and the title reads "Untitled dashboard" in `text-subtle`, with the pencil button 8 px after it

#### Scenario: The pencil is always visible

- **WHEN** an editor opens the dashboard "Shop sales" and the pointer is not over the title
- **THEN** the button "Rename dashboard" with the pencil icon is visible 8 px after the title, and it is visible on a device with no hover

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

#### Scenario: A click on the title

- **WHEN** an editor clicks the title "Shop sales"
- **THEN** the same title field opens with all the text selected, as with the pencil button; a viewer's click on the title opens nothing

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
- **THEN** the title becomes a field with focus, empty with the placeholder "Untitled dashboard" (or the typed title, selected), nothing is saved or sent, and the title typed there is shown in the header and stored with the first request as for a draft

#### Scenario: The menu after the first request

- **WHEN** the first request of a draft has stored the dashboard
- **THEN** the header shows the ⋯ button "Dashboard actions" with the menu of the editor

#### Scenario: The source is a link

- **WHEN** an editor opens the dashboard "Support load" whose source is "Helpdesk"
- **THEN** the meta row reads "Helpdesk · 2 widgets · …", "Helpdesk" is a link to `#/sources/<id>`, it is not underlined at rest and is underlined on hover and on focus

#### Scenario: A person who cannot open the source

- **WHEN** a viewer who has no `use` on the source opens the dashboard
- **THEN** the source's name is plain text, not a link and not a tab stop
