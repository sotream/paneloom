## MODIFIED Requirements

### Requirement: Top bar

The top bar SHALL be a `banner` 56 px high (its bottom line included) on `surface-default` with a 1 px `border-default` bottom line and `space-6` at its sides. It SHALL show, in this order, the brand (the static P and the text "Paneloom" in `title`), a 32 px gap, the links Dashboards and Sources, then at the right a primary New dashboard button for roles `editor` and `admin` on every page, the theme toggle and the account menu. It SHALL NOT show links to Build, Settings or Access. Each link SHALL be a `NavItem`: 56 px high, `space-3` at its sides, its label in `body-strong` centred on the bar's centre line (the brand's), `text-muted` and `text-default` on hover and when current, the same weight in every state so a link's width does not change. The current section's link SHALL carry `aria-current="page"` and a 2 px `accent-fill` line on the bar's bottom edge as wide as the link (not a filled pill); Settings SHALL have no line. From 640 px to 719 px the New dashboard button SHALL be icon-only (the `plus` icon), with "New dashboard" as its `aria-label` and as its Tooltip; from 720 px it SHALL show its text as before. With the Alerts count at "99+", the bar SHALL NOT overflow the viewport at 640 px and wider.

#### Scenario: A viewer

- **WHEN** a `viewer` is signed in
- **THEN** the bar has Dashboards, Sources, the theme toggle and the account menu, and no New dashboard button

#### Scenario: Active section

- **WHEN** the person is on Sources
- **THEN** a 2 px accent line is under Sources only, on the bar's bottom edge, and on `#/settings/general` no line shows

#### Scenario: An editor

- **WHEN** an `editor` is signed in
- **THEN** the bar also has the New dashboard button, which goes to `#/dashboards/new`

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

## ADDED Requirements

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
