## MODIFIED Requirements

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
