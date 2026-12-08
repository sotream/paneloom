## MODIFIED Requirements

### Requirement: Layout, navigation and routing

Signed in, the app SHALL render a `nav` with the accessible name "Main" holding the links "Build" (`#/build`), "Dashboards" (`#/dashboards`), "Sources" (`#/sources`), "Settings" (`#/settings`) and the button "Sign out"; the link of the current screen has `aria-current="page"`. Each screen SHALL render exactly one `main` landmark with one `h1`; after a route change the `h1` SHALL receive focus (`tabIndex=-1`). An unknown hash SHALL show the not-found screen of `app-navigation` "The not-found screens": the heading "Page not found" and a secondary button "Go to dashboards". `#/` and an empty hash SHALL go to `#/build`, or to `#/sources` when there is no source. A "Skip to content" link SHALL be the first focusable element and move focus to `main`.

#### Scenario: Navigation

- **GIVEN** a signed-in app
- **WHEN** the user follows each link of "Main"
- **THEN** the `h1` is "Build", "Dashboards", "Sources", "Settings" in turn, has focus, and the followed link has `aria-current="page"`

#### Scenario: Unknown route

- **WHEN** `go("#/nope")`
- **THEN** the heading "Page not found", the text "The link may be wrong or out of date." and the secondary button "Go to dashboards" are shown

#### Scenario: Landmarks

- **WHEN** every screen is rendered in turn
- **THEN** each has one `main`, one `h1`, one `nav` named "Main", and the first tab stop is "Skip to content"
