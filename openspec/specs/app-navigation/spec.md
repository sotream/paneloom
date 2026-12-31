# app-navigation Specification

## Purpose
TBD - created by archiving change app-navigation. Update Purpose after archive.

## Requirements

### Requirement: Top bar

The top bar SHALL be a `banner` 56 px high (its bottom line included) on `surface-default` with a 1 px `border-default` bottom line and `layout-page-inset` at its sides (40 px from 1024 px, 24 px from 640 to 1023 px, 16 px below 640 px; the token of "Page inset"). The bar SHALL use the token on every screen, the dashboard canvas included, so that the brand, the links and the account menu do not move between screens; the canvas itself keeps `space-6`. It SHALL show, in this order, the brand (the design-system `Logo`, `type="full"`, 28 px high, in a wrapper whose colour is `icon-muted`; see `sign-in-page`, "The Logo"), a 32 px gap, the links Dashboards and Sources (and Monitoring for `editor` and `admin`), then, right after the last link and `space-7` (32 px) from the right edge of its `NavItem`, the same gap as brand to links (the `NavItem`'s own padding makes the visible gap from its label larger, as designed), a primary New dashboard button with the `plus` icon for roles `editor` and `admin` on every page, and at the right the theme toggle and the account menu. It SHALL NOT show links to Build, Settings or Access. Each link SHALL be a `NavItem`: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line (the brand's), `text-muted` and `text-default` on hover and when current, the same weight in every state so a link's width does not change. On hover a link SHALL also take a `surface-hover` fill over its full 56 px height and width, with no radius, and a 2 px `border-strong` line on its bottom edge (the bar's bottom edge, the place of the accent line); the colour change stays. The current link keeps its `accent-fill` line, which covers the hover line, and its hover fill. The hover line SHALL use the same transition as the colour (`motion-duration-hover`, `motion-ease-standard`, on its colour only) and SHALL NOT move or change size, so it is the same under `prefers-reduced-motion`. The focus ring and `aria-current` are unchanged; no new token. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line on the bar's bottom edge as wide as the link (not a filled pill); Settings SHALL have no line. From 640 px to 719 px the New dashboard button SHALL be icon-only (the `plus` icon), with "New dashboard" as its `aria-label` and as its Tooltip; from 720 px it SHALL show its text as before. With the Alerts count at "99+", the bar SHALL NOT overflow the viewport at 640 px and wider.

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

#### Scenario: Hover on a link

- **WHEN** the pointer is over Sources in the light theme and Sources is not the current link
- **THEN** the link has the `surface-hover` fill (`#f0e7dc`) over its whole box (56 px high, `radius` 0), a 2 px `border-strong` line (`#beb0a2`) on the bar's bottom edge as wide as the link, and its label is `text-default`; the width of the link does not change

#### Scenario: Hover on the current link

- **WHEN** the pointer is over the current link
- **THEN** it has the `surface-hover` fill, the 2 px `accent-fill` line covers the `border-strong` line (no `border-strong` pixel shows), and `aria-current="page"` is still set

#### Scenario: Hover line in the dark theme

- **WHEN** the pointer is over a link in the dark theme
- **THEN** the fill is `surface-hover` (`#2D2E32`) and the line is `border-strong` (`#4A4B50`), with no literal colour in the styles

#### Scenario: Hover line and reduced motion

- **WHEN** the pointer enters a link, with and without a `prefers-reduced-motion` preference
- **THEN** the line is drawn in place on the link's bottom edge by the colour transition of `motion-duration-hover` only, with no slide, no growth and no transform, and the moving accent line is not affected

#### Scenario: Hover contrast

- **WHEN** the line is compared with the bar's `surface-default`
- **THEN** `border-strong` is 1.96:1 in the light theme and 1.89:1 in the dark theme, and the `surface-hover` fill alone is 1.14:1 and 1.22:1, which is why the line is part of the hover

### Requirement: Account menu

The account menu SHALL be a menu button 28 px high (`size-control-s`). It SHALL have `space-1` padding at its sides and `space-1` between its parts, and it SHALL show:

- the person's initial in a 24 px circle on `surface-sunken`: the first letter of the name, upper case, in `control` and `text-muted`;
- a 16 px chevron-down.

The button's accessible name SHALL be "Account menu", with a tooltip that gives the name. The menu SHALL show the name, the role, in token mode the line "Signed in with an access token", then Settings and Sign out as menu items (no framed button). Sign out SHALL send `POST /auth/logout` with the session's CSRF value in `x-paneloom-csrf`, with `redirect: "manual"`, in both auth modes; it SHALL NOT navigate to or link to `/auth/logout`. A `302` to `/` (an opaque redirect), or a `200` with an `endSession` address, is success and the app loads `/` (or that address); so is a `401` or `403` (no session is left to end), and the app loads `/`. A `5xx`, any other answer, or a network error SHALL leave the person on the current screen with the error `Notice` "Sign-out did not complete. Try again." under the bar, above the screen, and Sign out SHALL stay available. It SHALL NOT use "static token" as a name. It SHALL open with Enter, Space or ArrowDown, move with the arrow keys, Home and End, close with Escape and return focus to its button.

#### Scenario: The initial

- **WHEN** the signed-in label is "Ariel"
- **THEN** the button shows "A", is named "Account menu" and its tooltip says "Ariel"

#### Scenario: The size

- **WHEN** the bar is measured in light and dark at 1440 and 320 px
- **THEN** the account button is 28 px high and its circle is 24 px

#### Scenario: Sign out

- **WHEN** the person chooses Sign out
- **THEN** the app sends one `POST /auth/logout` carrying `x-paneloom-csrf` (see `oidc-login`, "Sign-out is POST only"), sends no `GET` to `/auth/logout`, and on the `302` to `/` loads `/` and shows the sign-in screen, in `oidc` and in `token` mode; nothing is read from or removed from `sessionStorage` for it

#### Scenario: Sign-out fails

- **GIVEN** `POST /auth/logout` answers `500`
- **WHEN** the person chooses Sign out
- **THEN** the app does not load `/`, the screen and the bar stay, the Notice "Sign-out did not complete. Try again." (`tone="error"`, `role="alert"`) shows under the bar above the screen, and Sign out is still in the menu

#### Scenario: Other failures

- **WHEN** `POST /auth/logout` answers `429` or `404`, or the request fails with no answer
- **THEN** the same Notice shows and the app does not load `/`

#### Scenario: No session left

- **WHEN** `POST /auth/logout` answers `401` or `403`
- **THEN** the app loads `/`, shows the sign-in screen and no Notice

#### Scenario: Retry

- **GIVEN** the Notice is shown
- **WHEN** the person chooses Sign out again and the server answers `302`
- **THEN** the request carries the same `x-paneloom-csrf` value, the Notice is gone and the app loads `/`

#### Scenario: The Notice clears

- **GIVEN** the Notice is shown
- **WHEN** the person opens another screen
- **THEN** the Notice is gone

#### Scenario: Escape

- **WHEN** the menu is open and the person presses Escape
- **THEN** the menu closes and the button has focus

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

### Requirement: Routes and old links

The app SHALL serve `#/dashboards`, `#/dashboards/new`, `#/dashboards/<id>`, `#/sources`, `#/sources/<id>` and `#/settings/<tab>` with the tabs `general`, `data-privacy` and `access-tokens`. `#/build`, `#/build/<id>`, `#/access` and `#/settings` SHALL redirect, replacing the history entry, to `#/dashboards/new`, `#/dashboards/<id>`, `#/settings/access-tokens` and `#/settings/general`.

#### Scenario: An old dashboard link

- **WHEN** the app opens `#/build/abc`
- **THEN** the address becomes `#/dashboards/abc` and that dashboard shows, and Back does not return to `#/build/abc`

#### Scenario: A tab the role may not see

- **WHEN** a non-admin opens `#/settings/access-tokens`
- **THEN** the app shows the not-found screen "Page not found" with "The link may be wrong or out of date." and "Go to dashboards"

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

### Requirement: Dashboards page

The Dashboards page SHALL follow "List page layout": no visible title, the visually hidden `h1` "Dashboards", the toolbar row of `dashboards-toolbar` (drawn only with at least one dashboard), and `space-6` under it the grid of dashboard cards of "Page frame and grid". Each card SHALL be that of "Dashboard card frame" and SHALL link to its dashboard. The card SHALL NOT lift. With no dashboards the page SHALL show "The Dashboards page with no dashboards".

#### Scenario: A card

- **WHEN** a dashboard has a KPI at the top and a wide chart below
- **THEN** its thumbnail shows a KPI cell above a wide line-chart cell in the same proportions as the grid, inside the card's frame

#### Scenario: The meta line

- **WHEN** a dashboard "Sales pipeline" on the source "Sales CRM" has 4 widgets and was updated an hour ago
- **THEN** the card shows "Sales pipeline" with "1 h ago" at its right, and under it "Sales CRM" with "4 widgets" at its right, and no visible "Updated"

#### Scenario: A restricted dashboard (Figma 593:22146 light, 593:22321 dark)

- **WHEN** the row of "Sales pipeline" has `restricted: true`
- **THEN** a lock follows the name, its tooltip and accessible name are "Restricted", no visible text says "Restricted", and an open dashboard's card has no lock

#### Scenario: Hover and focus

- **WHEN** the pointer is over a card, and when a card's link has keyboard focus
- **THEN** the card has `border-strong` and `shadow-popover` on hover, and `focus-ring-canvas` on focus, and the ⋯ button is visible in both; the card does not move up

#### Scenario: Menu on a card

- **WHEN** keyboard focus reaches a card's ⋯ button
- **THEN** the button is visible, and it is not a descendant of the card's link

#### Scenario: An empty dashboard

- **WHEN** a dashboard has no widget
- **THEN** its thumbnail is the dashed `empty` variant with "No widgets yet" and its second line has the source's name and nothing at the right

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

#### Scenario: A card with a match line

- **GIVEN** a search for "revenue"
- **WHEN** a dashboard "Sales pipeline" has a KPI card titled "Revenue" and a line chart titled "Revenue by month"
- **THEN** under the card's second line stands, in `label` and `text-default`, "KPI: Revenue · Line chart: Revenue by month"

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

### Requirement: Widget header icon order

The widget header SHALL show the icons that change the view in place first (Show as table), then a divider, then the icons that open the inspector (Show query, Edit). The divider SHALL be shown only when both groups are present. Keyboard order SHALL follow the visual order.

#### Scenario: A chart

- **WHEN** a line chart's header is shown to an editor
- **THEN** the order is Show as table, a divider, Show query, Edit

#### Scenario: A KPI card

- **WHEN** a KPI card's header is shown
- **THEN** it has Show query and Edit and no divider

### Requirement: Page transitions

On a route change the top bar and the page header SHALL NOT animate. The old content SHALL fade out over `--motion-duration-fast`, the new content SHALL fade in over `--motion-duration-base` with a 4 px rise, and the active-section line SHALL move over `--motion-duration-fast`. A theme switch SHALL cross-fade the page over `--motion-duration-base` using View Transitions where the browser has them, and switch plainly where it does not. With reduced motion the content change SHALL be opacity only over `--motion-duration-fast` (no rise), the line SHALL appear in place and the theme switch SHALL be plain.

#### Scenario: Navigating

- **WHEN** the person goes from Dashboards to Sources
- **THEN** the bar stays mounted, the old list fades out, the Sources content fades in with a 4 px rise and the line moves under Sources

#### Scenario: Reduced motion

- **WHEN** the person prefers reduced motion and navigates
- **THEN** no element moves; the content fades over fast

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

### Requirement: New dashboard is created once

Pressing a New dashboard button (the top bar's, the one of an empty Dashboards page, or a source card's "Create dashboard") SHALL open a draft (see "A new dashboard is a draft until its first request") and SHALL send no request that stores a dashboard. Pressing New dashboard while a draft is on screen SHALL keep that draft, with its title, message and source, and SHALL NOT open a second draft. The first request of a draft SHALL send exactly one `POST /api/v1/dashboards`; from that request until its answer the send button SHALL be disabled as while a turn is running (`chat-panel`, "Message box"), so that a second press or Enter cannot store a second dashboard; the page has switched to the panel layout at once (`dashboard-start-screen`, "On send the page switches to the dashboard layout") and the field is cleared, so a second Enter has nothing to send. Since opening a draft sends nothing, the New dashboard buttons SHALL have no busy state or spinner of their own.

#### Scenario: A double click

- **WHEN** an editor presses New dashboard twice in quick succession
- **THEN** one draft is on screen and no `POST /api/v1/dashboards` is sent

#### Scenario: New dashboard on a draft

- **GIVEN** a draft with the title "Sales" typed and a message typed
- **WHEN** the editor presses New dashboard in the top bar
- **THEN** the same draft stays on screen with "Sales" and the message, and nothing is sent

#### Scenario: Sending twice

- **WHEN** the person presses the send button of a draft twice in quick succession, or presses Enter twice
- **THEN** exactly one `POST /api/v1/dashboards` is sent

#### Scenario: The create fails

- **WHEN** the `POST /api/v1/dashboards` of the first request is refused
- **THEN** the page stays in the panel layout, the chat shows the error with Retry, the page is still the draft at `#/dashboards/new`, and the message is back in the panel's box (unless something else was typed there meanwhile) so it can be sent again

### Requirement: The MySQL source type tile

`SOURCE_TYPES` SHALL have a `mysql` entry with the `DatabaseIcon` and the label "MySQL", so that a `SourceCard` of type `mysql` shows the database icon in its tile and `sourceTypeLabel("mysql")` is "MySQL". A type that is not in `SOURCE_TYPES` keeps the database icon and its own name.

#### Scenario: A MySQL card

- **WHEN** a `SourceCard` is rendered with `type="mysql"`
- **THEN** its tile holds the database icon and `sourceTypeLabel("mysql")` returns "MySQL"

#### Scenario: An unknown type

- **WHEN** a `SourceCard` is rendered with a type that is not in `SOURCE_TYPES`
- **THEN** it shows the database icon and the type's own name

### Requirement: The Alerts item and tabs count what needs attention

For an `editor` or an `admin`, the app SHALL read three counts of the jobs the person can see: enabled alerts in `triggered`, enabled alerts in `error`, and enabled reports in `error`, each with the list filters (`enabled=true`, `state`) and `limit=100`. The Monitoring item (the item called "the Alerts item" in other requirements) of the top bar and of the narrow menu SHALL carry their sum as its `NavItem` count; on the Monitoring page the Alerts tab SHALL carry the two alert counts and the Reports tab the report count. Each `countLabel` SHALL be "1 needs attention" or "<n> need attention". The counts SHALL be read when the app opens, every 60 seconds while the document is visible, when the document becomes visible again, and after the person pauses, resumes, deletes or runs a job on the Alerts page; nothing SHALL be requested while the document is hidden. A failed read SHALL keep the last counts. A `viewer` has no Monitoring item and the app SHALL NOT request the counts. This replaces the sentence "The nav item's count badge is out of scope and waits for the designer." of `alerts-ui`.

#### Scenario: Alerts and a report

- **WHEN** an editor can see two `triggered` alerts, one `error` alert, one `triggered` alert with `enabled: false`, and one `error` report
- **THEN** the Monitoring item shows 4 and its name is "Monitoring, 4 need attention"; on the Monitoring page the Alerts tab shows 3 and the Reports tab 1

#### Scenario: All OK

- **WHEN** every job the person can see is `ok`, paused, or a report whose last run was partial or skipped
- **THEN** the Monitoring item and both tabs have no badge

#### Scenario: Refresh

- **WHEN** the tab is visible for 60 seconds, then hidden for 5 minutes, then visible again
- **THEN** the counts were read at the minute, not while hidden, and again on becoming visible

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** there is no Monitoring item and no request for the counts

### Requirement: Page header

Every page SHALL have a page header whose title is the page's `h1`. On the list pages of "List page layout" (Dashboards, Sources, Monitoring) and on Settings the header SHALL NOT be drawn: the `h1` is visually hidden and the page's action is in the toolbar row or the empty state; Settings has no page action. A visible title SHALL be in the `page-title` style (24/32 px, weight 500, letter spacing -1%). After a navigation the `h1` SHALL take focus. A nested page follows "Nested page header".

#### Scenario: A top-level page

- **WHEN** an admin opens Sources with at least one source
- **THEN** no title is drawn, the `h1` "Sources" is visually hidden, and "Add source" is at the right of the toolbar row; on `#/settings/general` no title is drawn either, and the `h1` "Settings" is visually hidden

#### Scenario: A nested page

- **WHEN** a person who is not an admin opens View data of a source
- **THEN** the header has the link "Sources" with a chevron, the title (the source's name) and a meta row, and no ⋯ button because the page has no action for them

#### Scenario: Focus

- **WHEN** the person follows the link "Dashboards" of a dashboard page
- **THEN** the Dashboards page's `h1` has focus

### Requirement: Layout thumbnail

The `LayoutThumbnail` SHALL be a 16:10 frame as wide as its container, on `surface-sunken` with a 1 px `border-default` and `radius-widget`, hidden from assistive technology, with no text and no data, using token variables only. It SHALL draw the dashboard's layout as a schematic by "Layout thumbnail glyphs", "Layout thumbnail rows and scale", "Layout thumbnail of a large dashboard" and, with no widget, "Layout thumbnail empty variant".

#### Scenario: A mixed layout

- **WHEN** a layout has two KPI cards in the first row, a line chart and a bar chart in the second
- **THEN** the thumbnail shows two KPI glyph cells above a line-chart cell and a bar-chart cell, the cells in the grid's proportions

#### Scenario: One row

- **WHEN** a layout is a single row of three KPI cards
- **THEN** the cells are drawn at the top at the height of one row of a three-row layout, not stretched to the frame

#### Scenario: No widget

- **WHEN** a dashboard has no widget
- **THEN** the thumbnail is the dashed variant with the label "No widgets yet" and nothing else

#### Scenario: A filter

- **WHEN** a layout holds a `Filter` widget
- **THEN** no cell is drawn for it

#### Scenario: A Filter row leaves no band

- **WHEN** a layout has a `Filter` alone in row 0, two KPI cards in row 1 and a line chart, a bar chart and a table below
- **THEN** the first drawn cell starts at the top inset, the rows below it are not lower because of the Filter's row, and no empty band is left

#### Scenario: Any empty row closes

- **WHEN** no drawn widget covers row 3 of a layout with widgets above and below it
- **THEN** row 3 is dropped, the cells below it move up and the drawing has no gap there

#### Scenario: A Filter beside a KPI

- **WHEN** a `Filter` and a KPI card are both in row 0
- **THEN** the KPI cell is drawn in row 0 and the row is not dropped

#### Scenario: A KPI in a roomy cell

- **WHEN** a `KpiCard` cell is 40 px high or more
- **THEN** its label bar and value bar are drawn with 10 px paddings and the value bar ends at least 10 px above the cell's bottom edge

#### Scenario: A KPI in a low cell

- **WHEN** a `KpiCard` cell is at least 28 px and less than 40 px high
- **THEN** the paddings shrink (never below 4 px), label and value are both drawn, and the value bar ends at least 4 px above the cell's bottom edge

#### Scenario: A KPI in a very low cell

- **WHEN** a `KpiCard` cell is less than 28 px high
- **THEN** only the value bar is drawn, centred vertically, and it ends at least 4 px above the cell's bottom edge

#### Scenario: Every glyph inside its cell

- **WHEN** a layout has a Filter row, one-row KPI cells and many rows
- **THEN** every bar, line point and row of every glyph lies inside its cell and none ends closer than 4 px to the cell's bottom edge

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

### Requirement: The Menu button shows the attention count

Below 640 px, when the attention count (the sum the Alerts item carries) is above 0, the Menu button SHALL show a dot with no number, drawn as the chat strip's unread dot (8 px circle, `accent-fill`, 2 px `surface-default` ring) centred on the button's top-right corner, `aria-hidden`, and its accessible name SHALL be "Menu, " and the `countLabel` of the Alerts item ("Menu, 3 need attention", "Menu, 1 needs attention"). With a count of 0, or for a role without the Alerts item, the Menu button SHALL be named "Menu" and SHALL have no dot. The Alerts item inside the open menu SHALL keep its `CountBadge`.

#### Scenario: Attention below 640 px

- **WHEN** an editor with a count of 3 uses a 639 px window
- **THEN** the Menu button has the dot, its name is "Menu, 3 need attention", and the open menu's Alerts item shows the badge "3"

#### Scenario: One

- **WHEN** the count is 1
- **THEN** the Menu button's name is "Menu, 1 needs attention"

#### Scenario: Nothing needs attention or a viewer

- **WHEN** the count is 0, or a `viewer` is signed in
- **THEN** the Menu button is named "Menu" and has no dot

### Requirement: Relative time

A time shown as "ago" SHALL be written by one function, from the person's local time zone, in the words of "Relative time words": a dashboard's update time, a source's "Uploaded", "Updated" and "Connected", a version, a History entry and an alert's check time. The full date and time SHALL stay in the `title` of its element, as "4 Dec 2026, 14:30" ("date-formats"), never by the browser's locale; on a dashboard card it is in a Tooltip ("Dashboard card tooltips").

#### Scenario: Minutes and hours

- **GIVEN** it is 14:30 on 18 Nov
- **WHEN** the times are 14:10, 11:45 and 09:00 on 18 Nov
- **THEN** they read "20 min ago", "2 h ago" and "5 h ago"

#### Scenario: Across midnight

- **GIVEN** it is 00:30 on 18 Nov
- **WHEN** the times are 00:05 and 23:50 on 17 Nov and 22:00 on 17 Nov
- **THEN** they read "25 min ago", "40 min ago" and "Yesterday"

#### Scenario: Days and dates

- **GIVEN** it is 18 Nov 2026
- **WHEN** the times are 16 Nov, 11 Nov, 10 Nov 2026 and 10 Nov 2025
- **THEN** they read "2 days ago", "7 days ago", "10 Nov" and "10 Nov 2025"

#### Scenario: Under a minute

- **WHEN** a time is 0 and 59 seconds before the clock
- **THEN** it reads "just now", so the cards say "Uploaded just now", "just now" (a dashboard) and "Connected just now"

#### Scenario: The future

- **WHEN** a time is 3 minutes after the browser's clock
- **THEN** it reads "just now"

#### Scenario: Design-system examples

- **WHEN** the `DashboardCard` story and tests show a card updated under a minute ago
- **THEN** its time reads "just now"

#### Scenario: The tooltip of an update time

- **GIVEN** it is 4 Dec 2026 and a dashboard card says "1 h ago"
- **WHEN** the person hovers the time and the dashboard was updated at 14:30 local time
- **THEN** the card's tooltip reads "Updated 4 Dec 2026, 14:30", `dateTime` holds the ISO instant and a screen reader reads "Updated 1 h ago"

### Requirement: One hover language for cards

`DashboardCard` and `SourceCard` SHALL share one hover language on the whole card: `border-strong` and `shadow-popover` while the pointer is over it, over `--motion-duration-hover` with `--motion-ease-standard`, and `focus-ring-canvas` when the card's link has `:focus-visible`. The ⋯ button SHALL show on hover and focus within, always where there is no hover. The rim of "Dashboard card tilt" is on a `DashboardCard`'s thumbnail and round a whole `SourceCard`. Only that thumbnail tilts.

#### Scenario: A source card hovers like a dashboard card

- **WHEN** the pointer is over a source card, and over a dashboard card
- **THEN** both cards have `border-strong` and `shadow-popover` and show the ⋯ button, and the metallic rim is on the source card and on the dashboard card's thumbnail

#### Scenario: A source card does not tilt

- **WHEN** a mouse moves over a source card
- **THEN** the card has no `transform` and no `--pl-tilt-x` or `--pl-tilt-y`; it may carry `--pl-rim-angle`, which only turns the rim

#### Scenario: Keyboard focus

- **WHEN** the link of a dashboard card, and the link of a source card, take focus with the keyboard
- **THEN** the dashboard card and the source card show `focus-ring-canvas`

### Requirement: Dashboard card tilt

With a mouse (a `pointerType` of `mouse`, on a device with `hover: hover`) and without a reduced-motion preference, the thumbnail of a `DashboardCard` SHALL lean toward the pointer by up to 7 degrees at its edge (`rotateX` from the vertical and `rotateY` from the horizontal position of the pointer against the thumbnail, held at the thumbnail's edge when the pointer is on the name row or the meta line) and SHALL grow by 2 % while it leans; the text under the thumbnail SHALL stay still. A metallic rim, a 1.5 px ring that runs round the thumbnail's edge, SHALL fade in on hover and out on leave and SHALL follow the pointer's angle. A `SourceCard` SHALL draw the same rim round the whole card (its edge, the same 1.5 px, colours, angle and fades), with no tilt and no scale, so the card and its text stay still; there SHALL be no glare on the thumbnail's surface, so nothing shines over the data. The rim SHALL be drawn from existing colour tokens only (`text-default` and `surface-default`, mixed; the light end in the dark theme is `text-default`). The tilt SHALL move over `--motion-duration-fast` while the pointer moves and return over `--motion-duration-slow`, the rim SHALL fade over `--motion-duration-base`, all with `--motion-ease-standard`. On touch, and with a reduced-motion preference, the thumbnail (and a `SourceCard`) SHALL NOT tilt, scale or show the rim and the hover SHALL be the border and shadow of "One hover language for cards" only.

#### Scenario: Leaning toward the pointer

- **WHEN** a mouse is at the top right corner of a card's thumbnail
- **THEN** the lean reaches 7 degrees on both axes, and with the pointer at the centre of the thumbnail the thumbnail does not lean

#### Scenario: The pointer leaves

- **WHEN** the pointer leaves the card
- **THEN** the thumbnail returns to flat and the rim fades out

#### Scenario: The text stays

- **WHEN** the thumbnail leans
- **THEN** the name row and the meta line have no transform

#### Scenario: Touch and reduced motion

- **WHEN** the person uses a touch screen, or has a reduced-motion preference
- **THEN** the thumbnail has no transform and no rim, and the hover shows `border-strong` and `shadow-popover`

#### Scenario: A source card has the rim

- **WHEN** a mouse moves over a source card
- **THEN** a 1.5 px metallic rim fades in round the whole card and its angle follows the pointer, and the card has no `transform`; on leave the rim fades out

#### Scenario: A source card on touch and reduced motion

- **WHEN** the person uses a touch screen, or has a reduced-motion preference, and hovers or taps a source card
- **THEN** the card shows `border-strong` and `shadow-popover` only, with no rim

### Requirement: A new dashboard is a draft until its first request

`#/dashboards/new` SHALL show a draft: a dashboard page held only in the page's memory, with nothing stored. A draft SHALL NOT be listed on the Dashboards page, and leaving it before its first request SHALL store nothing. The first request sent from the draft's chat SHALL store the dashboard with `POST /api/v1/dashboards` (`sourceId` the draft's chosen source, `dashboard` the empty document with the draft's title), then send that request to the stored dashboard's chat as any later message is sent, and replace the address with `#/dashboards/<id>` (replacing the history entry). When the store fails, the draft SHALL stay a draft in the panel layout, keep its title, and the request's text SHALL return to the panel's message box (unless something else was typed there meanwhile) and to the tab's memory. When the store succeeds and the request then fails, the dashboard SHALL stay stored and the error SHALL show as for any message. Widgets are added only through the chat, so nothing on a draft needs a stored id before the first request. A dashboard that was stored empty before this change SHALL stay listed and can be deleted.

The draft's title SHALL be shown as text in the header, "Untitled dashboard" in `text-subtle` at first, and edited in the header's title field (opened by the pencil button or a click on the title, "Dashboard page header"), which accepts no more characters than the title limit of a dashboard. The first request SHALL store the typed title, trimmed; an empty or whitespace-only title SHALL be stored as "Untitled dashboard". After the store, the title is changed with Rename, as for any dashboard.

The page SHALL show no "Draft" or "unsaved" badge, no "This dashboard is saved with your first request." line and no other mark that the dashboard is not stored; the draft shows the start screen (`dashboard-start-screen`).

A typed but unsent chat message and a typed title SHALL be kept in the tab's memory when the person leaves the draft, and SHALL be put into the next draft opened in that tab. Both SHALL be cleared when the first request is sent (the message comes back if the store fails) and on a reload of the page. They SHALL NOT be written to `localStorage`, `sessionStorage`, the URL or the server.

#### Scenario: Opening a draft

- **WHEN** an editor opens `#/dashboards/new`
- **THEN** no `POST /api/v1/dashboards` or `PUT /api/v1/dashboards/:id` is sent, and `GET /api/v1/dashboards` does not list a new dashboard

#### Scenario: Leaving a draft

- **WHEN** the person opens a draft, chooses a source and goes to Dashboards without sending
- **THEN** no dashboard is stored and the list is the same as before

#### Scenario: The first request

- **GIVEN** a draft on the source "CRM" with the title "Pipeline"
- **WHEN** the person sends "Deals by stage"
- **THEN** one `POST /api/v1/dashboards` stores `{ sourceId: <CRM>, dashboard }` with the title "Pipeline", the request is posted to the stored dashboard's chat, and the address becomes `#/dashboards/<id>` with no new history entry

#### Scenario: An empty title

- **WHEN** the person sends the first request of a draft whose title field is empty or holds only spaces
- **THEN** the stored dashboard's title is "Untitled dashboard"

#### Scenario: The request fails after the store

- **WHEN** the first request's store succeeds and its chat answer fails
- **THEN** the dashboard is stored and listed, the address is `#/dashboards/<id>`, and the chat shows the error as for any message

#### Scenario: Kept for the next draft

- **GIVEN** a draft with the title "Churn" and the unsent message "Churn per month"
- **WHEN** the person goes to Sources and then presses New dashboard
- **THEN** the new draft has the title "Churn" and the message "Churn per month"

#### Scenario: Cleared on send

- **WHEN** the first request of a draft is sent and the person later presses New dashboard
- **THEN** the new draft's title reads "Untitled dashboard" and its message field is empty

#### Scenario: Cleared on reload

- **GIVEN** a draft with a typed title and message
- **WHEN** the page is reloaded
- **THEN** the draft's title reads "Untitled dashboard" and its message field is empty, and `localStorage` and `sessionStorage` hold neither text

#### Scenario: No badge

- **WHEN** a draft is on screen
- **THEN** the page shows no text "Draft" or "Unsaved" and no badge for it

### Requirement: The Alerts section

This requirement extends "Top bar" and "Routes and old links" without restating them. `app-shell` holds a pending delta of "Top bar", and both apply. For `editor` and `admin`, the top bar SHALL show a third `NavItem`, "Monitoring", after Sources (`AppNav` `showAlerts`), current on `#/alerts` and `#/alerts/reports`; the addresses stay `#/alerts` and `#/alerts/reports`. Where other requirements say "the Alerts item", they mean this item, and "the Alerts page" is the Monitoring page. A `viewer` SHALL NOT see it. The app SHALL also serve:

- `#/alerts`: the Alerts page on its Alerts tab.
- `#/alerts/reports`: its Reports tab.
- `#/settings/webhooks`: the Webhooks tab of Settings.
- `#/dashboards/<id>/alerts/<widgetId>/<alertId>`: the dashboard with that widget selected, the inspector on its Alerts tab and the form of that alert open (a widget can hold several alerts). An alert id that is unknown, belongs to another widget, or is hidden from the caller (the API answers `404` `alert_not_found`) SHALL open the widget's list of alerts instead. `#/dashboards/<id>/alerts/<widgetId>` SHALL open that list. An unknown widget id SHALL open the dashboard with nothing selected.

For a `viewer`, `#/alerts`, `#/alerts/reports` and `#/settings/webhooks` SHALL show the not-found screen. The Monitoring page SHALL have the tabs "Alerts" and "Reports" in the tab bar of "List page layout", using the design-system `Tabs`; the active tab is in the hash. It has no visible title; its visually hidden `h1` is "Monitoring". The item's count is "The Alerts item and tabs count what needs attention".

#### Scenario: An editor

- **WHEN** an `editor` is signed in on `#/alerts/reports`
- **THEN** the bar shows Dashboards, Sources and Monitoring, Monitoring is current with its accent line, the address is still `#/alerts/reports`, and the Reports tab is selected

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in and opens `#/alerts`
- **THEN** the bar has no Monitoring item and the not-found screen shows

#### Scenario: A deep link to a widget's alerts

- **WHEN** an editor opens `#/dashboards/<id>/alerts/<widgetId>/<alertId>` of one of the two alerts of a KPI card
- **THEN** the dashboard shows with that card selected, the inspector open on Alerts and the form of that alert open; Back returns to the previous page

#### Scenario: An alert id that does not open

- **WHEN** the editor opens the same address with an unknown alert id, and then with the id of an alert of another widget
- **THEN** each time the dashboard shows the card selected and the inspector on Alerts with the card's list, and no form is open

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

### Requirement: Page inset

The list pages (Dashboards, Sources, Monitoring, Settings and the source page) SHALL start `layout-page-inset` from the left edge of the window, not centred. Dashboards and Sources have no maximum width: they end `layout-page-inset` from the right edge ("Card grid columns" of `app-shell`). The source page is at most `layout-max-page` (1200 px) wide; on Monitoring and Settings the tab line runs to the right inset and the content is at most 960 px wide ("Page widths"). The top bar uses the same inset ("Top bar"); the dashboard canvas keeps `space-6` around it.

#### Scenario: Left-aligned

- **WHEN** Sources is shown in a 1920 px window
- **THEN** the page starts 40 px from the left edge, ends 40 px from the right edge, and is not centred

#### Scenario: The source page

- **WHEN** a source page is shown in a 1920 px window
- **THEN** it starts 40 px from the left edge, is at most 1200 px wide, and is not centred

#### Scenario: The canvas

- **WHEN** a dashboard is open in a 1440 px window
- **THEN** the canvas has `space-6` around it and the bar's brand is still 40 px from the left edge

### Requirement: All text sits on one line

All text of a list page SHALL sit on one line, `layout-page-inset` from the left edge: intro text, the first tab, the toolbar row, and the left edge of every frame ("One table look", "Framed settings lists"). Text inside a frame is further in by its cell padding. Nothing takes a negative inline margin: there SHALL be no `-12px` bleed on a table, a `SettingsRow`, a tab or a heading. The one permitted exception is the transient hover layer of the first page tab ("Tabs" in `widget-inspector`): its hover fill and hover line may start `space-3` before the inset line, as an outset of a pseudo-element and not a margin; at rest and selected nothing sticks out.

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
- **THEN** the "General settings" tab text and the left border of the framed list are 40 px from the left edge, and nothing sticks out to the left of them while no tab is hovered

#### Scenario: No scroll at the narrowest

- **WHEN** a list page is shown in a 320 px window
- **THEN** the inset is 16 px and the page has no horizontal scroll

#### Scenario: The first tab hover is the only outset

- **WHEN** the pointer is over the first tab on Webhooks in a 1440 px window
- **THEN** the tab's hover fill and line start 28 px from the left edge, while the label, the row's line, the toolbar and the table stay at 40 px; when the pointer leaves, nothing sticks out

### Requirement: The top bar gap before New dashboard

The gap from the right edge of the last `NavItem` to "New dashboard" SHALL be `space-7` (32 px), the same as brand to links (Figma `AppNav` 415:4362).

#### Scenario: The gap

- **WHEN** an editor opens Dashboards in a 1440 px window
- **THEN** the left edge of "New dashboard" is 32 px from the right edge of the Monitoring `NavItem`, and 32 px is also the gap from the brand to the first link

### Requirement: Toolbar rows that stay

On Sources, "Add source" SHALL stay in the toolbar row, at its left. The Activity filters SHALL stay in a toolbar row, at its left, above the table. Neither SHALL move to the tab bar or to `AppNav`.

#### Scenario: Add source

- **GIVEN** an admin and two sources
- **WHEN** `#/sources` is shown in a 1440 px window
- **THEN** "Add source" is the first item of the toolbar row, on the inset line, and `AppNav` has only "New dashboard" as an action

#### Scenario: Activity filters

- **WHEN** an admin opens `#/alerts/activity`
- **THEN** the filters are at the left of the toolbar row above the table, and the tab bar holds the tabs only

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

### Requirement: A dashboard card marks widgets that need editing

With `needsEditing` above 0 (the row's `brokenWidgets`, see `dashboards-api`) `DashboardCard` SHALL show, in place of the widget count, `triangle-alert` at 12 px (`aria-hidden`) and "<needsEditing> of <widgetCount> need editing", icon and text in `status-warning`; a dashboard with one widget says "1 widget needs editing". With 0 or absent the count stays. The warning is text, not a button.

#### Scenario: Two widgets

- **WHEN** a card has `needsEditing` `2` and `widgetCount` `4`
- **THEN** the right of its second line reads "2 of 4 need editing" with the warning icon, and no "4 widgets"

#### Scenario: One widget

- **WHEN** `needsEditing` is `1` with `widgetCount` `31`, and with `widgetCount` `1`
- **THEN** the lines read "1 of 31 needs editing" and "1 widget needs editing"

#### Scenario: Nothing to fix, or not an editor

- **WHEN** `needsEditing` is `0` or absent
- **THEN** the second line has the widget count and no warning

#### Scenario: With a search match

- **WHEN** the card has `needsEditing` `2` and a search match line
- **THEN** the warning is on the second line and the match line is under it

#### Scenario: It goes away

- **WHEN** the widgets are edited to fit or removed and the Dashboards page is shown again
- **THEN** the card has no warning

### Requirement: The not-found screens

A wrong address, a dashboard the person cannot open and a source the person cannot open SHALL each show one screen built from `EmptyState` with the illustration `paneloom-09` (`illustrations`) and one secondary `Button` (not primary: "New dashboard" in the top bar is the primary action). The screen SHALL be centred as every `EmptyState` ("The empty state is centred in its block"), with the heading in the one `h1` of the screen, which takes focus after the route change. The text SHALL be:

| Case | Heading | Text | Button, goes to |
| --- | --- | --- | --- |
| A wrong address, or a Settings tab the person cannot open (`#/settings/activity` and `#/settings/access-tokens` for a role that has no such tab) | Page not found | The link may be wrong or out of date. | Go to dashboards, `#/dashboards` |
| A dashboard that was deleted or that the person cannot open | Can’t open this dashboard | It was deleted, or you don’t have access. Ask the person who shared the link. | Go to dashboards, `#/dashboards` |
| A source that was deleted or that the person cannot open | Can’t open this source | It was deleted, or you don’t have access. Ask an admin. | Go to sources, `#/sources` |

In the two texts with two sentences the second sentence SHALL start on a new line (a line break, not a wrap that depends on the width). "Deleted" and "no access" SHALL be one screen: nothing on it, in its text, its title or its markup, SHALL tell the two cases apart, and the API answers the same for both (`404`). There SHALL be no separate "No access" screen for a dashboard or a source. In the top bar no section SHALL be current for a wrong address (no link has `aria-current="page"`), Dashboards SHALL be current for the dashboard screen and Sources for the source screen. A dashboard that goes away while it is open (the page learns of it by a `404` of a later request) SHALL show the dashboard screen, not "Page not found".

#### Scenario: A wrong address

- **WHEN** the app opens `#/nope`
- **THEN** `paneloom-09`, the heading "Page not found", the text "The link may be wrong or out of date." and a secondary "Go to dashboards" show, and no link of the top bar has `aria-current="page"`

#### Scenario: A Settings tab the role cannot open

- **WHEN** an editor opens `#/settings/access-tokens`
- **THEN** the same screen as for a wrong address shows

#### Scenario: A dashboard

- **GIVEN** `GET /api/v1/dashboards/d1` answers `404`
- **WHEN** `#/dashboards/d1` is opened
- **THEN** the heading "Can’t open this dashboard", the text "It was deleted, or you don’t have access." and, on a new line, "Ask the person who shared the link.", and "Go to dashboards" show, and Dashboards is the current link of the top bar

#### Scenario: A source

- **GIVEN** `GET /api/v1/sources/s1` answers `404`
- **WHEN** `#/sources/s1` is opened
- **THEN** the heading "Can’t open this source", the text "It was deleted, or you don’t have access." and, on a new line, "Ask an admin.", and "Go to sources" show, and Sources is the current link of the top bar

#### Scenario: Deleted and no access look the same

- **GIVEN** one dashboard that was deleted and one that exists but the person has no access to
- **WHEN** each is opened
- **THEN** both screens have the same text and markup

#### Scenario: A dashboard goes away while open

- **GIVEN** a dashboard is open and is deleted by another person
- **WHEN** the page learns of it
- **THEN** the dashboard screen ("Can’t open this dashboard") shows, not "Page not found"

#### Scenario: The button is secondary

- **WHEN** any of the three screens is shown
- **THEN** its one button is a secondary `Button` that goes to the address of its row, and the screen holds one illustration, `paneloom-09`, `aria-hidden`, and one `h1`

### Requirement: The thumbnail draws rows

This extends "Layout thumbnail". The `LayoutThumbnail` SHALL draw the rows the canvas draws on a wide canvas: the layout of `GET /api/v1/dashboards` read with `layoutRows` (`layout-rules` "Rows of a layout"), each row in one line, its cells in the proportions of their widths and the row's height, the rows one under the other with the 4 px gap. It does not split rows into lines, and the rest of "Layout thumbnail" (glyphs, scaling, no `Filter`, the empty variant) stays.

#### Scenario: A row the model sized

- **WHEN** a stored layout has a KPI card of `h` 2 beside a line chart of `h` 3 in row 0
- **THEN** the thumbnail draws one row of the KPI cell and the line-chart cell at 3 to 9, both as high as four rows

#### Scenario: Canvas and thumbnail agree

- **WHEN** a dashboard is arranged by hand and the Dashboards page is opened
- **THEN** the thumbnail shows the same rows, in the same order and proportions, as the canvas at 1040 px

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

A page table SHALL keep its natural width (`page-table-widths`), at least 560 px and at most 960 px, from the inset line. A table narrower than 560 px SHALL give the spare width to the column before ⋯ (or the last column): Secret in Webhooks. View data follows the same rule with at most its page's 1200 px. The Activity table is always 960 px where the window has room.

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

On Monitoring and Settings the tables and settings forms SHALL be at most 960 px wide, from the inset line, and the intro text and the settings lists at most 720 px. 960 SHALL be a limit and never drawn, a local measure in `packages/frontend/src/ui/ui.css`, with no token. The source page SHALL keep 1200 px. Dashboards and Sources SHALL have no maximum width, only their card grid's column cap ("Card grid columns" of `app-shell`).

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

- **WHEN** an admin on Monitoring goes from Alerts to Reports and then to Activity
- **THEN** the tab bar holds the tabs only on each, always 48 px high, and the one tab stop and the arrow keys are the tabs'

#### Scenario: A narrow screen

- **WHEN** Monitoring is shown in a 400 px window
- **THEN** the tabs scroll sideways and the page has no horizontal scroll

### Requirement: Activity is a Monitoring page

This extends "The Alerts section": `#/alerts/activity` is Monitoring on its Activity tab (`activity-log`), and the top bar's Monitoring item is current there. `#/settings/activity` SHALL redirect to it, replacing the history entry.

#### Scenario: An old link

- **WHEN** an admin opens `#/settings/activity`
- **THEN** the address becomes `#/alerts/activity`, the Activity tab shows, and Back does not return to the old address

### Requirement: A pinned actions column

In Alerts and Reports, when the table scrolls sideways inside its frame, the ⋯ column, header cell included, SHALL stay pinned at the right edge over the scrolled columns, with the row's own background (hover included). Its menu SHALL work at any scroll position. The same design-system rule MAY apply to Webhooks.

#### Scenario: A narrow window

- **WHEN** Reports is shown in a 700 px window and the table is at its start
- **THEN** the ⋯ of every row is visible at the right edge and opens its menu

### Requirement: Dashboard card frame

A `DashboardCard` SHALL be `surface-default` with a 1 px `border-default`, `radius-widget` and `space-3` padding, holding the `LayoutThumbnail` and, `space-3` below, the text. The grid does not change. The title is the link, stretched over the whole card. Cards of one grid row SHALL be equally high. The frame and the text SHALL NOT move when the thumbnail tilts.

#### Scenario: A match in one card of a row

- **WHEN** a search gives one card of a grid row a match line
- **THEN** every card of that row is as high as that card

### Requirement: Dashboard card text

The text SHALL be two lines, `space-1` apart. Line 1: the name (`title`, one line, ellipsis), the lock if restricted (12 px, `text-subtle`), and at the right the relative update time (`label`, `text-subtle`), never cut. Line 2: the source's name (`label`, `text-muted`), cut in the middle (“Dashboard card tooltips”), and at the right the widget count (`label`, `text-subtle`) or the warning; a dashboard with no widget has nothing there. A match line is a third line.

#### Scenario: A long name and source on a narrow card

- **GIVEN** a card 320 px wide, restricted, with a long name, a source name of 60 characters and 2 of 4 widgets to fix
- **WHEN** it is shown
- **THEN** it has two lines: the lock, the whole time and the whole warning show, the name ends with an ellipsis and the source keeps its start and end

#### Scenario: A click on the time, the lock or the source

- **WHEN** a person clicks the time, the lock or the source name of a card
- **THEN** the dashboard opens, in a new tab with Ctrl, Cmd or the middle button

### Requirement: Dashboard card menu and rename

The ⋯ button SHALL sit at the top right of the thumbnail, `space-2` from its edges, outside the tilting layer: 28 px, `surface-default`, 1 px `border-default`, shown on hover and focus within the card, always on touch, and a sibling of the link. During rename the input SHALL take line 1, with the time and lock hidden, and the card's height SHALL NOT change.

#### Scenario: The menu while the thumbnail tilts

- **WHEN** a mouse moves over a card
- **THEN** the thumbnail leans and the ⋯ button does not move

#### Scenario: Rename keeps the height

- **WHEN** an editor chooses Rename on a restricted card
- **THEN** line 1 is the input alone and the card is as high as before

### Requirement: The Dashboards page with no dashboards

A page with no dashboards SHALL show the `EmptyState` of "Empty pages": for an editor and an admin "Build your first dashboard" with a primary New dashboard button, or, with no source, "Add your data" with a button to Sources.

#### Scenario: An admin with no source

- **WHEN** an admin with no source and no dashboard opens the page
- **THEN** it shows "Add your data" with a button to Sources

### Requirement: Dashboard card data and actions

`GET /api/v1/dashboards` SHALL give each dashboard's `layout` and `widgetCount`. Rename and Delete dashboard in a card's ⋯ menu SHALL be there only for `editor` and `admin` and, when the row has `level`, only with `edit` or `manage`. Duplicate follows the role alone: it makes the person's own dashboard from data they can already see.

#### Scenario: A row without a level

- **WHEN** an editor opens the menu of a card whose row has no `level`
- **THEN** it has Rename and Delete dashboard

### Requirement: Relative time words

The function of "Relative time" SHALL write "just now" under 1 minute and for a time in the future; "<n> min ago" under 1 hour; "<n> h ago" for the same calendar day; "Yesterday" for the day before (the boundary is local midnight); "<n> days ago" for 2 to 7 calendar days; earlier "12 Nov", with the year when it is not this one ("date-formats"). Design-system examples SHALL use these words, never "now" or "2 d ago".

#### Scenario: Two hours across midnight

- **WHEN** it is 00:30 and the time is 22:30
- **THEN** it reads "Yesterday"

### Requirement: Layout thumbnail glyphs

Each widget SHALL be a cell at its place on the 12-column grid, 4 px gaps: `KpiCard` label and value bars, `LineChart` a polyline, `BarChart` bars shortening downwards, `DataTable` header and row bars. Cells are `surface-default`, `border-default`, `radius-control`; bars and lines `border-strong`. Glyphs stay inside their cell, 4 px off its bottom. A low KPI cell first shrinks its paddings (not below 4 px), then keeps only the value bar.

#### Scenario: A table

- **WHEN** a layout holds a `DataTable`
- **THEN** its cell has a header bar and row bars

### Requirement: Layout thumbnail rows and scale

A `Filter` SHALL NOT be drawn. A row that no drawn widget covers closes up: the cells below move up. Up to 12 rows counted after that, the rows are scaled to fill the frame's height inside its inset, with a floor of three rows' height.

#### Scenario: Eleven and twelve rows

- **WHEN** a layout has 11 or 12 covered rows
- **THEN** every cell is whole inside the frame

### Requirement: Layout thumbnail of a large dashboard

With more than 12 covered rows the rows SHALL have the height they have in a 12-row layout, drawn from the top. The drawing runs to the frame's bottom edge with no inset there. A cell the edge crosses is cut, not shortened; a cell wholly below is not drawn. No fade and no count label.

#### Scenario: Twenty-one widgets

- **WHEN** a dashboard with 21 widgets covers more than 12 rows
- **THEN** its top rows are drawn at the 12-row height, the last visible cells are cut by the frame's bottom edge and no cell lies wholly below it

### Requirement: Layout thumbnail empty variant

With no widget the thumbnail SHALL draw dashed `border-strong` outlines of a typical layout at 70% and, centred, a label on `surface-default` with a 1 px `border-default`: the `layout-grid` icon and "No widgets yet" in `label` and `text-subtle`.

#### Scenario: The empty drawing

- **WHEN** a dashboard has no widget
- **THEN** five dashed outlines stand behind the label

### Requirement: An empty dashboard shows no update time

The meta line of a dashboard with no widget SHALL show its source and "no widgets yet", with no update time.

#### Scenario: No widgets

- **WHEN** a dashboard has no widget
- **THEN** the line has no "Updated"

### Requirement: Space in empty states

The actions of an `EmptyState` SHALL be `space-6` under its text. On Dashboards, "No dashboards found" SHALL be `space-8` under the toolbar row, in place of the distance of the grid.

#### Scenario: No results

- **WHEN** a search matches nothing
- **THEN** the state starts 48 px under the toolbar

### Requirement: Dashboard card tooltips

The update time, the lock and the source name of a `DashboardCard` SHALL use the design-system `Tooltip`, never `title`, and add no tab stop. The time's reads “Updated 4 Dec 2026, 14:30”, the lock's “Restricted”. The source name has one only while it is cut; it then also shows while the card's link has keyboard focus, and Esc closes it. The link's accessible description SHALL be the full update time, “Restricted” when it is, and the source name.

#### Scenario: Keyboard

- **GIVEN** a restricted card whose source name is cut
- **WHEN** its link gets focus from the keyboard
- **THEN** the tooltip with the whole source name shows at once, and the link is described by the full time, “Restricted” and the source name

#### Scenario: A name that fits

- **WHEN** a person hovers or focuses a card whose source name is whole
- **THEN** no tooltip with the source name shows

#### Scenario: Tab stops

- **WHEN** a person tabs through a card with a menu
- **THEN** the stops are the link and the ⋯ button only

### Requirement: Nested page header

A nested page (the dashboard page and View data) SHALL show a link to its parent above the title (the `chevron-left` icon and the parent's name, 2 px apart, `control` and `text-muted`), the title row with the ⋯ menu button (28 px) at its right, and under the title a meta row in `label` and `text-subtle`, 4 px between the rows. The ⋯ button SHALL be drawn only when the page has actions for the person. The link to the parent SHALL go to the parent's route.

#### Scenario: View data

- **WHEN** an admin and an editor open View data of a source
- **THEN** both see the link “Sources” with a chevron, the title (the source's name) and a meta row; the admin has the ⋯ button and the editor has none
