## MODIFIED Requirements

### Requirement: Top bar

The top bar SHALL be a `banner` 56 px high (its bottom line included) on `surface-default` with a 1 px `border-default` bottom line and `layout-page-inset` at its sides (40 px from 1024 px, 24 px from 640 to 1023 px, 16 px below 640 px; the token of "Page inset"). The bar SHALL use the token on every screen, the dashboard canvas included, so that the brand, the links and the account menu do not move between screens; the canvas itself keeps `space-6`. It SHALL show, in this order, the brand (the design-system `Logo`, `type="full"`, 28 px high, in a wrapper whose colour is `icon-muted`; see `sign-in-page`, "The Logo"), a 32 px gap, the links Dashboards and Sources (and Monitoring for `editor` and `admin`), then, right after the last link and `space-7` (32 px) from the right edge of its `NavItem`, the same gap as brand to links (the `NavItem`'s own padding makes the visible gap from its label larger, as designed), a primary New dashboard button with the `plus` icon for roles `editor` and `admin` on every page, and at the right the theme toggle and the account menu. It SHALL NOT show links to Build, Settings or Access. Each link SHALL be a `NavItem`: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line (the brand's), `text-muted` and `text-default` on hover and when current, the same weight in every state so a link's width does not change. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line on the bar's bottom edge as wide as the link (not a filled pill); Settings SHALL have no line. From 640 px to 719 px the New dashboard button SHALL be icon-only (the `plus` icon), with "New dashboard" as its `aria-label` and as its Tooltip; from 720 px it SHALL show its text as before. With the Alerts count at "99+", the bar SHALL NOT overflow the viewport at 640 px and wider.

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
