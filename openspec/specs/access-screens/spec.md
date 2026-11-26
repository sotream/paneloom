# access-screens Specification

## Purpose
TBD - created by archiving change share-ui. Update Purpose after archive.

## Requirements

### Requirement: The Share dialog

Share… in the dashboard's ⋯ menu (`app-navigation`, "Dashboard page header") SHALL open the `share` `Dialog` (`dialog-notice`, "The share dialog") titled "Share “<title>”" (curly quotes, U+201C and U+201D). It SHALL read `GET /api/v1/dashboards/:id/grants` when it opens, show the `Skeleton` in its body while that runs, and the error `Notice` "Who has access could not be loaded." with no other block when it fails. It SHALL read nothing else but `GET /api/v1/people` (the picker) and the source list the dashboard page already holds.

The mode SHALL be the answer's `mode`: "Everyone in Paneloom" with the description "Anyone whose role allows it can open this dashboard." for `open`, and "Only people on the list" with "Admins and the people below can open it. Nobody else sees that it exists." for `restricted`. Choosing the other radio SHALL send `PATCH /api/v1/dashboards/:id/access` with `{ mode }` at once; on success the dialog, the header and the dashboard's `access` SHALL show the new mode; on a failure the radio SHALL return to the mode before (see "A failed change").

In the restricted mode the body SHALL show the add row ("Adding people and groups"), then "People with access" with, first, the owner (`GrantRow` `owner`, from `owner` of the answer; no row when `owner` is `null`), then one `GrantRow` `grant` per grant in the answer's order, and under the list the line "Only people on this list and admins can open the link." In the open mode it SHALL show no add row and no owner row, and the grants (every level, so that none is hidden while it waits for the restricted mode) under "People on the list", with the line "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it." under them; with no grant the list, its heading and the line are left out.

A row's name SHALL be the principal's `label`, or its `id` when the label is empty (a person who has not signed in yet). Its caption SHALL follow "Role captions". Changing a row's level SHALL send `POST /api/v1/dashboards/:id/grants` with the same principal and the new level (the API changes the existing row, `200`), and the row SHALL show the answer's `level`, `effectiveLevel` and `limit`. "Remove <name>" SHALL send `DELETE /api/v1/dashboards/:id/grants/:grantId` with no confirmation (giving it back is one step in the same dialog) and remove the row on `204`. While a row's change is sent, that row is `busy`. A grant with `self: true` (the caller's own, or a group the caller is in; `resource-access`) SHALL be a `GrantRow` `self`: its level as text and no "Remove", because the API refuses a change of one's own grant. The owner row stays `owner` when it is the caller. A grant to an API token SHALL show its level as text (as the `self` variant does) for a caller who is not an `admin`, because only an admin may grant to a token, and keep "Remove". Copy link SHALL copy the dashboard's address, as Copy link of the ⋯ menu does, and show the copied state of `CopyButton`.

#### Scenario: Restricted (Figma 512:14135, 512:14244)

- **GIVEN** the restricted dashboard "Revenue overview" owned by "Nina" with grants to "Finn Larsen" (`edit`), the group "finance" (`view`), a person not signed in yet (`view`) and the token "CI exports" (`view`)
- **WHEN** an admin chooses Share…
- **THEN** the dialog "Share “Revenue overview”" shows "Only people on the list" checked, the add row, "People with access" with Nina (Owner), Finn Larsen (Can edit), finance ("Group", Can view), the person's id cut with an ellipsis ("Not signed in yet", Can view) and CI exports ("API token", Can view), and the line "Only people on this list and admins can open the link."

#### Scenario: Open (Figma 512:14353)

- **GIVEN** the open dashboard "Revenue overview" with one grant, `manage` to "Finn Larsen"
- **WHEN** its owner chooses Share…
- **THEN** "Everyone in Paneloom" is checked, there is no add row and no owner row, the list "People on the list" holds Finn Larsen with Can manage, and the line under it reads "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it."

#### Scenario: Open with every level

- **GIVEN** the open dashboard "Revenue overview" with grants `view` to the group "finance", `edit` to "Fiona Chen" and `manage` to "Finn Larsen"
- **WHEN** its owner chooses Share…
- **THEN** the list "People on the list" holds the three rows in the answer's order, each with its level select and "Remove", there is no add row and no "Add people or groups" field, and the line "Anyone can view an open dashboard. Can view here keeps the grant for when only people on the list can open it." is under the list

#### Scenario: Restrict

- **WHEN** the owner checks "Only people on the list" on an open dashboard
- **THEN** one `PATCH /dashboards/{id}/access` with `{ "mode": "restricted" }` is sent, and on its answer the add row and the owner row appear

#### Scenario: Change a level (Figma 583:21897, 584:21328)

- **WHEN** the owner chooses "Can manage" for Finn Larsen
- **THEN** one `POST /dashboards/{id}/grants` with `{ "principal": { "kind": "user", "id": "<Finn's id>" }, "level": "manage" }` is sent, the row's select is disabled while it runs, and the row shows "Can manage" after the `200`

#### Scenario: Remove

- **WHEN** the owner presses "Remove finance"
- **THEN** one `DELETE /dashboards/{id}/grants/{grantId}` is sent with no confirmation, and the row is gone after the `204`

#### Scenario: A token for a non-admin

- **WHEN** an editor who owns the dashboard opens Share… and the list holds a grant to the token "CI exports"
- **THEN** its row shows "Can view" as text with no select, and "Remove CI exports"

#### Scenario: The caller's own grant

- **GIVEN** a restricted dashboard where the caller holds `manage` through the group "finance" (`self: true` on that grant)
- **WHEN** the caller opens Share…
- **THEN** the "finance" row shows "Can manage" as text, with no level select and no "Remove finance"

#### Scenario: Copy link

- **WHEN** the person presses "Copy link"
- **THEN** the dashboard's address is on the clipboard and the button shows its copied state; nothing is sent to the server

### Requirement: Adding people and groups

In the restricted mode of the Share dialog and in the source access dialog, the add row SHALL hold the `Combobox` named "Add people or groups" with the placeholder "Search by name, or type a group" and, on a dashboard, the level select for new grants ("Can view" first). The picker SHALL work as follows, `q` being the typed text without spaces at its ends:

- With `q` empty the menu is closed. Otherwise, 250 ms after the last keystroke, the app SHALL send `GET /api/v1/people?q=<q>` (cancelling a previous one still running) and the menu SHALL show the `MenuMessage` `loading` "Searching…" until the answer.
- The menu SHALL then hold a `MenuSection` "People" with the people of the answer (at most 20; each with the `user` icon and its label, or its id when the label is empty), and a `MenuSection` "Groups" with the group names of this dashboard's or source's grants that contain `q` (case-insensitive; `users` icon), followed by the option "Add group “<q>”" (`plus` icon) unless one of those names is exactly `q`. Groups are not listed by the server: a group is the exact value of the group claim, which the person types. "Add group" SHALL be left out when `q` is longer than 100 characters or holds a control, format or line-separator character (the API answers `400` for it).
- With no person, the "People" section SHALL be replaced by the `MenuMessage` `empty` "No people match “<q>”." (Figma 510:13861). When `GET /people` fails, it SHALL be replaced by the `MenuMessage` `empty` "People could not be loaded.", and the "Groups" section stays.
- Choosing a person or a group SHALL send `POST .../grants` with `{ principal: { kind: "user" | "group", id }, level }` (`level` from the level select on a dashboard, `use` on a source). On `201` the row SHALL be added at the end of the list; on `200` (the principal already had a grant) its row SHALL show the new level. The field SHALL then be empty, the menu closed and focus in the field. A failure follows "A failed change"; the field keeps its text.
- The picker SHALL NOT offer API tokens (the owner's decision): a token grant is shown and can be changed or removed, but it is added through the API only.

#### Scenario: Picking a person (Figma 512:14587)

- **WHEN** the owner types "fin" and `GET /people?q=fin` answers Finn Larsen and Fiona Chen, and the dashboard has a grant to the group "finance"
- **THEN** the menu shows "People" with Finn Larsen and Fiona Chen, "Groups" with finance and "Add group “fin”", and choosing Fiona Chen with "Can view" in the level select sends one `POST` with `{ "principal": { "kind": "user", "id": "<Fiona's id>" }, "level": "view" }` and adds her row

#### Scenario: Typing

- **WHEN** the person types "f", "fi" and "fin" within 250 ms
- **THEN** one `GET /people?q=fin` is sent, and "Searching…" shows until it answers

#### Scenario: A new group

- **WHEN** the person types "analysts", no person matches and no grant names that group
- **THEN** the menu shows "No people match “analysts”." and "Add group “analysts”", and choosing it sends `{ "principal": { "kind": "group", "id": "analysts" }, ... }`

#### Scenario: Spaces at the ends

- **WHEN** the person types "  analysts "
- **THEN** the request is `q=analysts` and the option is "Add group “analysts”"

#### Scenario: No tokens

- **WHEN** an admin types the name of an API token
- **THEN** the menu offers no token

### Requirement: Role captions

A `GrantRow`'s caption SHALL come from `limit` and `effectiveLevel` of the grants answer (`resource-access`, "A grant shows what it gives" and "The grant list names the owner's level"), and from the principal's kind when there is no `limit`, by one function:

| row | `limit` | `effectiveLevel` | caption |
| --- | --- | --- | --- |
| grant or owner, person or token | `role` | `view` | "Limited to view by their role" |
| owner | `role` | `null` | "No access with their role" |
| grant or owner, person | `unknown_role` | `null` | "Role unknown until they sign in again" |
| grant or owner, person | `inactive` | `null` | "Not signed in yet" |
| grant or owner, token | `inactive` | `null` | "Revoked or expired token" |
| grant, group | none | the level | "Group" |
| grant or owner, token | none | the level | "API token" |
| grant or owner, person | none | the level | no caption |

A caption from `limit` replaces the kind's caption. The level select SHALL keep showing `level`, the stored level, so that the person sees what they chose and, in the caption, what it gives. The captions SHALL be the same in both modes of the dashboard and on a source (where `limit: "role"` does not occur).

#### Scenario: Role limits (Figma 583:21777, 584:21325)

- **GIVEN** a restricted dashboard whose owner "Nina" last signed in as `viewer`, and a grant of `edit` to "Finn Larsen", last signed in as `viewer`
- **THEN** Nina's row reads "No access with their role" with "Owner", and Finn's row reads "Limited to view by their role" with the select on "Can edit"

#### Scenario: The same owner on an open dashboard

- **WHEN** the dashboard is open
- **THEN** Nina's row is not shown (the open mode has no owner row); after it is restricted again, it reads "No access with their role"

#### Scenario: Not signed in yet

- **WHEN** a grant's principal is a person with `limit: "inactive"` and an empty label
- **THEN** its row reads "Not signed in yet" and is named by its id

#### Scenario: Role unknown

- **WHEN** a grant's principal is a person with `limit: "unknown_role"` (signed in, no role stored)
- **THEN** its row reads "Role unknown until they sign in again"

#### Scenario: A revoked token

- **WHEN** a grant's principal is a token with `limit: "inactive"`
- **THEN** its row reads "Revoked or expired token"

### Requirement: A failed change

When a change made in the Share dialog or the source access dialog fails (the mode, adding, a level, a removal), the first block of the dialog's body SHALL be an error `Notice` with the title "Couldn’t change access" and a message by the answer (U+2019 in "Couldn’t"):

- no answer, a `5xx` or another unexpected answer: "Nothing was changed. Check your connection and try again.";
- `403 forbidden` (a change of one's own grant, a grant to a group one is in, a level above one's own, a token by a non-admin): "Nothing was changed. You can’t make this change."

The control that was changed SHALL show its value before the change. The `Notice` SHALL be removed when the next change starts. Two answers are not failures of this kind: `409 source_restricted` shows "The source is restricted" below, and `404` of the dashboard or the source closes the dialog and follows "Lost access". `409 dashboards_open` on a source opens the restrict confirmation.

#### Scenario: Change failed (Figma 583:21661, 584:21322)

- **WHEN** the owner chooses "Can manage" for Finn Larsen and the request fails without an answer
- **THEN** the body starts with "Couldn’t change access" / "Nothing was changed. Check your connection and try again.", Finn's select shows "Can edit" again, and the rest of the dialog is unchanged

#### Scenario: Forbidden

- **WHEN** a manager picks, in the picker, a group they are in that has no grant yet, and the server answers `403 forbidden`
- **THEN** the `Notice` reads "Couldn’t change access" / "Nothing was changed. You can’t make this change." and no row is added

#### Scenario: The next change

- **WHEN** the `Notice` is shown and the person removes a row
- **THEN** the `Notice` is gone while the removal runs

### Requirement: The source is restricted

A dashboard on a restricted source is always restricted (`resource-access`, "A restricted source is not exposed through a dashboard"). The Share dialog SHALL know this from the source list the dashboard page holds (`GET /api/v1/sources`): the source is restricted when its row has `restricted: true`, or when the dashboard's `sourceId` is not in the list (an open source is visible to every role, so a source the caller cannot see is restricted). Then "Everyone in Paneloom" SHALL be disabled, and its description SHALL be "This dashboard’s source is restricted, so the dashboard stays restricted." (U+2019). When `PATCH .../access` answers `409 source_restricted` (the source was restricted meanwhile), the dialog SHALL show the same state, with no error `Notice`.

#### Scenario: Source is restricted (Figma 512:14473)

- **GIVEN** the dashboard's source is restricted
- **WHEN** the owner opens Share…
- **THEN** "Only people on the list" is checked, "Everyone in Paneloom" is disabled with the description "This dashboard’s source is restricted, so the dashboard stays restricted.", and the rest is the restricted dialog

#### Scenario: A hidden source

- **GIVEN** a `manage` grantee who has no `use` on the dashboard's source, so it is not in their `GET /sources`
- **WHEN** they open Share…
- **THEN** "Everyone in Paneloom" is disabled as above

#### Scenario: Restricted meanwhile

- **WHEN** the owner checks "Everyone in Paneloom" and the server answers `409 source_restricted`
- **THEN** "Only people on the list" is checked again, "Everyone in Paneloom" is disabled with that description, and no error `Notice` is shown

### Requirement: The source access dialog

Access… in a source card's ⋯ menu (`source-screens`, "A source card"; an admin in a person's session) SHALL open the `share` `Dialog` titled "Access to “<name>”" for the source. It SHALL read `GET /api/v1/sources/:id/grants` (the `Skeleton` and the load error of "The Share dialog"). The fieldset SHALL be "Who can use it" with "Everyone in Paneloom", "Anyone whose role allows it can use this source.", and "Only people on the list", "Admins and the people below can use it. Others see only the dashboards shared with them." (a person with a grant on a dashboard over the source still sees its name and the tables its queries name). There is one level, `use`: the add row has no level select, the rows no select, and adding sends `level: "use"`. There is no owner row, no line under the list and no Copy link; the footer holds "Done". In the restricted mode the list is headed "People with access" under the add row; in the open mode the add row is left out and the grants, if any, are listed under "People with access" with "Remove", so that they can be removed. Choosing "Everyone in Paneloom" SHALL send `PATCH /api/v1/sources/:id/access` with `{ "mode": "open" }`; the source's restricted dashboards stay restricted (the API's rule). Choosing "Only people on the list" SHALL send `{ "mode": "restricted" }` and follow "Restricting a source with open dashboards" when it answers `409 dashboards_open`. Changes, captions and failures are those of the Share dialog.

#### Scenario: Source access (Figma 589:22009, 589:22120)

- **GIVEN** the restricted source "Sales CRM" with `use` grants to Finn Larsen, the group "finance", a person not signed in yet and the token "CI exports"
- **WHEN** an admin chooses Access… on its card
- **THEN** the dialog "Access to “Sales CRM”" shows "Who can use it" with "Only people on the list" checked, the combobox with no level select, "People with access" with four rows that have "Remove" buttons and no select, no owner row, and only "Done" in the footer

#### Scenario: An open source with grants

- **GIVEN** the open source "Sales CRM" with a `use` grant to the group "finance"
- **WHEN** an admin chooses Access… on its card
- **THEN** "Everyone in Paneloom" is checked, there is no add row, "People with access" holds the "finance" row with "Remove finance" and no select

#### Scenario: Adding to a source

- **WHEN** the admin picks Fiona Chen
- **THEN** one `POST /sources/{id}/grants` with `{ "principal": { "kind": "user", "id": "<Fiona's id>" }, "level": "use" }` is sent

### Requirement: Restricting a source with open dashboards

When `PATCH /api/v1/sources/:id/access` with `{ "mode": "restricted" }` answers `409 dashboards_open` with `{ dashboards: [{ id, title, jobs }], jobs }`, the app SHALL open a `confirm` `Dialog` over the source access dialog, titled "Restrict “<name>”?", with one paragraph built from that body (`n` the number of dashboards, the titles in the answer's order, joined by ", "):

- `n` > 1: "<n> dashboards use this source and are open to everyone. They will become restricted too: <titles>."; `n` = 1: "1 dashboard uses this source and is open to everyone. It will become restricted too: <title>.";
- then, when `jobs` > 1: " <jobs> alerts and reports may pause unless their creators get access first."; `jobs` = 1: " 1 alert or report may pause unless its creator gets access first."; `jobs` = 0: nothing.

The footer SHALL hold "Cancel" and the `primary` (not `danger`) button "Restrict source and <n> dashboards" ("Restrict source and 1 dashboard" for one). Cancel, Escape and the scrim SHALL close the confirmation only and leave the source open, with "Everyone in Paneloom" checked. The primary button SHALL send `PATCH .../access` with `{ "mode": "restricted", "restrictDashboards": true }`; while it runs both buttons are disabled; on success the confirmation closes and the source access dialog shows the restricted mode; on a failure the confirmation closes and the source access dialog shows "A failed change".

#### Scenario: Restrict confirm (Figma 593:23633, 593:23746)

- **GIVEN** the open source "Sales CRM" with the open dashboards "Shop sales" and "Delivery time by city" and a `409` body with `jobs: 3`
- **WHEN** the admin checks "Only people on the list"
- **THEN** a `confirm` dialog "Restrict “Sales CRM”?" says "2 dashboards use this source and are open to everyone. They will become restricted too: Shop sales, Delivery time by city. 3 alerts and reports may pause unless their creators get access first." with "Cancel" and the primary "Restrict source and 2 dashboards", and focus is on Cancel

#### Scenario: Confirm

- **WHEN** the admin presses "Restrict source and 2 dashboards"
- **THEN** one `PATCH /sources/{id}/access` with `{ "mode": "restricted", "restrictDashboards": true }` is sent, and after its answer the confirmation is closed and the source dialog shows "Only people on the list" checked

#### Scenario: Cancel

- **WHEN** the admin presses Cancel
- **THEN** nothing more is sent, the source stays open and "Everyone in Paneloom" is checked

#### Scenario: No jobs

- **WHEN** the body has one dashboard "Shop sales" and `jobs: 0`
- **THEN** the paragraph is "1 dashboard uses this source and is open to everyone. It will become restricted too: Shop sales." and the button "Restrict source and 1 dashboard"

### Requirement: A view-only dashboard

When the caller's `level` on the dashboard is `view` (`access.level`), the dashboard page SHALL show no control that changes it: no pencil, no Rename, Email report… or Delete dashboard (`app-navigation`), no control that edits a widget (the pencil of a widget header and the inspector's changes), and no message box: in its place the chat panel shows "You can view this conversation but can’t send messages." (`chat-panel`, "Message box"). Filters, Show query, Copy for AI, export, Copy link and Version history (without Restore) stay. This holds for a `viewer` on any dashboard as well (its level is always `view`). The header's meta row SHALL end with " · You can view this dashboard but not edit it" (Figma 593:22495 light, 593:22510 dark) only when a grant limits someone whose role could edit: `level` `view` and the session's role `editor` or `admin`. A `viewer` is view-only everywhere, so their meta row has no such note; the chat caption says it.

#### Scenario: View-only (Figma 593:22495)

- **GIVEN** an editor with a `view` grant on the restricted dashboard "Sales overview" on "Sales CRM", 7 widgets
- **WHEN** they open it
- **THEN** the meta row reads "Sales CRM · 7 widgets · Updated now · You can view this dashboard but not edit it", the widgets have Show query and no edit control, the header has no pencil, and the chat panel shows "You can view this conversation but can’t send messages." and no message box

#### Scenario: A viewer

- **WHEN** a `viewer` opens an open dashboard "Sales overview" on "Sales CRM", 7 widgets
- **THEN** the meta row reads "Sales CRM · 7 widgets · Updated now" with no view-only note, the page has no edit control, and the chat panel shows "You can view this conversation but can’t send messages."

#### Scenario: An editor with edit

- **WHEN** an editor whose `level` on the dashboard is `edit` opens it
- **THEN** the meta row has no view-only note

### Requirement: Lost access

When access to a dashboard that the app is showing is lost (a grant revoked, the dashboard restricted), the next request about it answers `404 dashboard_not_found`, exactly as for a dashboard that does not exist (`resource-access`). The app SHALL then show the screen it shows for a missing dashboard, with no new text, and close any dialog of that dashboard (Share, Version history, Email report…). It SHALL NOT say that access was lost: the answer cannot tell the two apart, by design.

#### Scenario: Revoked while open

- **GIVEN** a person viewing a restricted dashboard through a group grant
- **WHEN** the grant is removed and the person runs a widget
- **THEN** the run answers `404 dashboard_not_found` and the app shows the same screen as for an unknown dashboard id

#### Scenario: Removed from the list

- **WHEN** that person opens Dashboards
- **THEN** the dashboard is not in the list
