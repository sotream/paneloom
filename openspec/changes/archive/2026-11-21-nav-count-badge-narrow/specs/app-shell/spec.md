## MODIFIED Requirements

### Requirement: Accessibility, themes and responsiveness

Every interactive element SHALL be reachable and operable by keyboard with a visible focus style; every form field SHALL have a programmatic label; status text that changes without a navigation (loading, saved, built) SHALL be in an element with `role="status"` and failures in `role="alert"`; no meaning SHALL be carried by colour alone. `src/theme.css` SHALL define the colour variables for light and for dark under `@media (prefers-color-scheme: dark)`, with a comment that it is interim, and text and background pairs of at least 4.5:1 contrast in both. The document SHALL have `lang="en"` and a viewport meta tag. At widths below 640 px the navigation SHALL collapse to a button "Menu" that toggles it (`aria-expanded`), with the dot and the name "Menu, <countLabel>" while the attention count is above 0 (see `app-navigation`); from 640 px the bar SHALL stay, without horizontal scrolling of the page; no screen SHALL need horizontal scrolling of the page at 320 px width.

#### Scenario: Labels

- **WHEN** every form of the app is rendered
- **THEN** each input, select and textarea is found by `getByLabelText`

#### Scenario: Contrast

- **WHEN** the colour variable pairs listed in `docs/ui.md` are read from `theme.css` for light and for dark
- **THEN** each pair has a contrast ratio of at least 4.5 to 1

#### Scenario: Narrow navigation

- **GIVEN** a viewport of 360 px (the matchMedia stub reports a narrow screen)
- **WHEN** the app is rendered signed in
- **THEN** the links of "Main" are hidden until the button "Menu" is pressed, and `aria-expanded` follows

#### Scenario: The bar at 640 px

- **GIVEN** an editor with "99+" on the Alerts item
- **WHEN** the window is 640 px wide
- **THEN** the bar is shown (no Menu button) and the page has no horizontal scroll
