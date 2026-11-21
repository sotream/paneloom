## MODIFIED Requirements

### Requirement: Dashboard page header

The dashboard page SHALL have the nested page header of "Page header": a link back above the title (the `chevron-left` icon and "Dashboards", `control` and `text-muted`), the title, at the right of the title a pencil button named "Rename dashboard" and a ⋯ menu button named "Dashboard actions", and under it the meta row (source name, widget count, update time) in `label` and `text-subtle`. On a draft (see "A new dashboard is a draft until its first request") the header SHALL show no ⋯ button, and the title SHALL be the draft's editable title field; the ⋯ button SHALL appear once the dashboard is stored. The pencil button SHALL be an `IconButton` with the `pencil` icon (`PencilIcon`, with its hover gesture), the accessible name and tooltip "Rename dashboard", always visible (not only on hover or focus, so that it works on touch), and present only where Rename is present (below). It SHALL turn the title into a text field, the same field that Rename opens: the whole text selected and focused, the title's limit, the accessible name "Dashboard title". Enter SHALL save, and so SHALL leaving the field (blur); Escape SHALL cancel and restore the previous title; an empty or whitespace-only value, and a value equal to the title, SHALL save nothing and keep the previous title. Saving SHALL be Rename's save, below. While the field is open the pencil button SHALL be hidden and, when the field closes, focus SHALL return to the title. When the title is wider than the space it has, it SHALL be cut with an ellipsis on one line and the pencil button and the ⋯ button SHALL stay visible at its right. The menu SHALL hold three groups, in order, with a divider between two groups that both have an item: Copy link, Copy for AI and Email report…; then Rename, Duplicate and Version history; then Delete dashboard (danger tone, last). Rename, Duplicate, Email report… and Delete dashboard SHALL be present for `editor` and `admin` only; an action the role may not use SHALL be absent. Rename and the pencil button SHALL also be absent when the dashboard's `level` for the caller is below `edit` (a view-only dashboard); a dashboard with no `level` follows the role alone. On a draft the pencil button SHALL follow the role alone (the caller creates the dashboard). Rename SHALL open the title field of the header, the one the pencil button opens (it is a second route to the same field, not a second field), and SHALL save the new title as a new version of the same dashboard. Duplicate SHALL create a new dashboard with the same source and content, titled "<title> (copy)", and open it. Copy link SHALL copy the dashboard's address. Email report… SHALL open the report dialog of `alerts-screens` for a new report with this dashboard chosen. Delete SHALL ask for confirmation as the Dashboards page does today.

#### Scenario: A viewer

- **WHEN** a `viewer` opens the menu
- **THEN** it holds Copy link and Copy for AI, a divider, and Version history, and no Email report…, Rename, Duplicate or Delete

#### Scenario: An editor

- **WHEN** an `editor` opens the menu
- **THEN** it holds, in order, Copy link, Copy for AI, Email report…, a divider, Rename, Duplicate, Version history, a divider, and Delete dashboard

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
- **THEN** the header has no button named "Rename dashboard" and the menu has no Rename

#### Scenario: Name and tooltip

- **WHEN** an editor hovers or focuses the pencil button
- **THEN** its accessible name is "Rename dashboard" and its tooltip says "Rename dashboard"

#### Scenario: The pencil on a draft

- **WHEN** an editor presses the pencil button on a draft
- **THEN** the draft's title field takes focus with its text selected, nothing is saved or sent, and the title typed there is stored with the first request as for a draft

#### Scenario: The menu after the first request

- **WHEN** the first request of a draft has stored the dashboard
- **THEN** the header shows the ⋯ button "Dashboard actions" with the menu of the editor

### Requirement: The dashboard card's menu

The ⋯ menu of a card on the Dashboards page SHALL hold, in order, Rename and Duplicate (for `editor` and `admin` only), Copy link, and for them a divider and Delete dashboard (danger tone, last). Rename SHALL edit the title in place on the card (Enter saves and so does leaving the field, Escape cancels and restores the previous title, an empty or unchanged value saves nothing and keeps the previous title, focus returns to the title's link) and save a new version with `PUT /api/v1/dashboards/:id` on the version just read; Duplicate SHALL store a copy with `POST /api/v1/dashboards` on the same source, titled "<title> (copy)" (cut to the title limit), and open it. No new route is used; they are the calls of the dashboard page's menu.

#### Scenario: Rename on the card

- **WHEN** an editor chooses Rename on a card, types "Sales" and presses Enter
- **THEN** one `PUT` carries the dashboard with the title "Sales" and the card shows "Sales"

#### Scenario: Leaving the card's field saves

- **WHEN** an editor chooses Rename on a card, types "Sales" and moves focus elsewhere
- **THEN** one `PUT` carries the title "Sales"

#### Scenario: Escape or an empty value on the card

- **WHEN** an editor chooses Rename on a card and types "Sales" and presses Escape, or deletes all the text and presses Enter or leaves the field
- **THEN** no `PUT` is sent and the card shows its previous title

#### Scenario: Duplicate on the card

- **WHEN** an editor chooses Duplicate on the card "CRM overview"
- **THEN** one `POST` stores "CRM overview (copy)" and the new dashboard opens

#### Scenario: A viewer

- **WHEN** a viewer opens the menu of a card
- **THEN** it holds Copy link only
