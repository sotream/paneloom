# app-shell Specification

## Purpose
TBD - created by archiving change add-app-frontend. Update Purpose after archive.

## Requirements

### Requirement: Package, entry and dependencies

`@paneloom/frontend` SHALL export `App` (a React component with the optional props `fetch`, `storage`, `now`, defaulting to the globals) and `main.tsx` SHALL mount it on `#root` in `StrictMode`. The workspace dependency edges SHALL be those of group 6a plus `frontend -> catalog`; `@paneloom/frontend` SHALL have the `dependencies` `@paneloom/catalog` (`workspace:*`), `@paneloom/design-system` (`workspace:*`), `react`, `react-dom`, and the `devDependencies` of group 1 plus exactly `jsdom`, `@testing-library/react`, `@testing-library/user-event`, all exact versions. The frontend SHALL import from `@paneloom/catalog` types and layout constants only (no runtime validator). `pnpm check` SHALL run the frontend tests with no server, Docker, PostgreSQL, Ollama or network.

This requirement amends `monorepo-skeleton` and `app-config` of earlier changes (declared edges).

#### Scenario: Edges and dependencies

- **WHEN** the `workspace:*` dependencies of the seven packages are listed and `packages/frontend/package.json` is read
- **THEN** the edges are those of group 6a plus `frontend -> catalog`, and the dependency names are exactly as above

#### Scenario: Entry

- **WHEN** `App` is rendered with `API`, `STORE` and no token
- **THEN** the sign-in screen is shown and no request was made

#### Scenario: No runtime validator

- **WHEN** the files of `packages/frontend/src` are searched for imports of `@paneloom/catalog`
- **THEN** every such import is `import type` or of the names `layoutRules`

### Requirement: Sign-in and session

With no session the app SHALL show the sign-in screen of `sign-in-page` (`main`, the heading "Sign in", the field "Access token" with `type="password"` and `autocomplete="off"`, the button "Sign in"). Submitting SHALL cut the spaces at both ends and send `POST /auth/token-login` with `{ "token": <value> }` (`token-session`). On `204` the app SHALL read `GET /api/v1/session` with the cookie and go to the first screen (`#/sources` when the source list is empty, otherwise `#/build`). On `401` the field SHALL be in `error` with the `role="alert"` text "That token was not accepted."; on a network failure the error `Notice` "The server could not be reached. Try again in a moment." shows and the field keeps its value. Any `401` from a later call SHALL show the sign-in screen with the info `Notice` "Your session ended. Sign in again." The token SHALL be kept nowhere (`token-session`, "The browser keeps no token"). Sign out is `POST /auth/logout` (`app-navigation`).

#### Scenario: Good token

- **GIVEN** `API` answers `POST /auth/token-login` `204`, `GET /api/v1/session` `200` and `GET /api/v1/sources` `{ "sources": [] }`
- **WHEN** the user types `T` into "Access token" and presses "Sign in"
- **THEN** the login body held `T`, no later call carried `Authorization`, `STORE` is empty, and the heading "Sources" is shown with the first-run text of `source-screens`

#### Scenario: Bad token

- **GIVEN** `API` answers `POST /auth/token-login` `401`
- **WHEN** the user signs in with `x`
- **THEN** the alert "That token was not accepted." is shown, the field is in `error`, `STORE` is empty

#### Scenario: Server unreachable

- **GIVEN** the call to `POST /auth/token-login` fails with no answer
- **WHEN** the user signs in with `T`
- **THEN** the Notice "The server could not be reached. Try again in a moment." is shown, the field is not in `error` and still holds `T`, `STORE` is empty

#### Scenario: Session ends

- **GIVEN** a signed-in app and `API` answering `401` to `GET /api/v1/sources`
- **WHEN** the sources screen loads
- **THEN** the sign-in screen shows "Your session ended. Sign in again."

#### Scenario: Token stays out of sight

- **WHEN** the user has signed in with `T`
- **THEN** `document.body.innerHTML`, `location.href`, `localStorage` and `sessionStorage` do not contain `T`

#### Scenario: Sign out

- **WHEN** the user presses "Sign out" and `POST /auth/logout` answers `302`
- **THEN** the app loads `/` and the sign-in screen is shown (also for `401` and `403`); when it answers `500` the app stays signed in and shows "Sign-out did not complete. Try again."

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

### Requirement: No external requests and a self-contained build

The built app SHALL make no request to another origin: no `http(s)://` or `//` URL in `index.html`, the CSS, or the JavaScript other than these strings, which are constants and message text and are never requested: the XML namespace constants `http://www.w3.org/2000/svg` (SVG), `http://www.w3.org/1999/xlink` (XLink), `http://www.w3.org/1998/Math/MathML` (MathML) and `http://www.w3.org/XML/1998/namespace` (XML) held by React DOM, the base `https://react.dev/errors/` of React's error messages, and, in the designer's static P, the namespace name `http://c2pa.org/manifest` (an attribute of her file); no web font, no analytics, no CDN. Requests of the app SHALL be to relative `/api/v1/...` paths only.

#### Scenario: Built files

- **WHEN** `vite build` has run and `dist` is searched for `https?://` and `//` URLs
- **THEN** the only matches are the four XML namespace constants (SVG, XLink, MathML and XML), the `react.dev/errors/` base and the `c2pa` namespace name listed above, and `index.html` references only relative `/assets/` files and `/favicon.svg`

#### Scenario: Requests

- **WHEN** every scenario of this change ran with the recording `API`
- **THEN** every recorded path starts with `/api/v1/`

### Requirement: Page frame and grid

The list pages Dashboards, Sources and Monitoring SHALL start `layout-page-inset` from the left of the window ("Page inset" of `app-navigation`), not centred; the space above their first row is the one of `app-navigation` "List page layout" (`space-7` above a list or a toolbar row, `space-8` above an empty state) and the first tab of the Monitoring tab bar starts on the same line. Dashboards SHALL be at most 1200 px wide (`layout-max-page`). Sources SHALL have no maximum width: its content runs from `layout-page-inset` at the left to `layout-page-inset` at the right edge of the window, and its card grid follows "Card grid columns". Monitoring and Settings SHALL be at most 960 px of content wide ("Page widths" of `app-navigation`) and the source page at most 1200 px (`layout-max-page`). The cards SHALL sit in a grid whose columns are at least 320 px wide, the same rule on both pages; the gap differs. The gap between the cards of the Dashboards page SHALL be `space-7` (32 px) between columns and `space-8` (48 px) between rows, because each card has its name and meta line under the thumbnail; the gap between the cards of the Sources page SHALL stay `space-6` (24 px), because its cards have no text under them. The inset follows `layout-page-inset`: 40 px from 1024 px, 24 px from 640 to 1023 px, 16 px (`space-4`) below 640 px. The dashboard page and View data SHALL keep their widths; the dashboard canvas SHALL have `space-6` around it. The 1200 px and the 320 px are the designer's measures, written once as named custom properties with a comment that no token carries them.

#### Scenario: A wide window

- **WHEN** Dashboards and Sources are each shown in a 1920 px window with ten cards
- **THEN** the page content starts 40 px from the left edge and ends 40 px from the right edge, is not centred, and the toolbar row starts on the same 40 px line

#### Scenario: Three columns

- **WHEN** Dashboards and Sources are each shown in a 1280 px window with six cards
- **THEN** both lay their cards out in the same three columns, in two rows, with the gap of each page: 32 px between columns and 48 px between rows on Dashboards, 24 px on Sources

#### Scenario: Three columns on Dashboards

- **WHEN** Dashboards is shown in a 1280 px window with six cards
- **THEN** the cards are laid out in three columns of 378.67 px with a 32 px gap between columns and a 48 px gap between the two rows, and the page starts 40 px from the left edge of the window

#### Scenario: Three columns on Sources

- **WHEN** Sources is shown in a 1280 px window with six cards
- **THEN** the cards are laid out in three columns of 384 px with a 24 px gap, in two rows, and the page starts 40 px from the left edge of the window and is not centred

#### Scenario: The cap

- **WHEN** the window is 1920 px wide
- **THEN** the content starts 40 px from the left edge, ends 40 px from the right edge, is not centred, and no space is left empty at the right of the cards

#### Scenario: Narrower

- **WHEN** the window is 800 px wide
- **THEN** the grid has two columns, and at 600 px one, on both pages

#### Scenario: Other pages keep their frame

- **WHEN** the source page, Monitoring and Settings are shown in a 2560 px window
- **THEN** the source page content is at most 1200 px wide, the Monitoring table at most 960 px and the Settings forms at most 720 px, all from 40 px

#### Scenario: One measure

- **WHEN** the stylesheets of the design system and the frontend are searched for `1200px`
- **THEN** it appears once, as the named property, with the comment

### Requirement: Card grid columns

The card grid of Dashboards and Sources (`.pl-card-grid`) SHALL be a CSS grid with `auto-fill` columns and `min(5, floor((room + gap) / (320 + gap)))` columns, where `room` is the grid's width and `gap` its column gap (32 px on Dashboards, 24 px on Sources). The cards SHALL share the room equally, so a column is added as soon as another 320 px column fits, and never a sixth. Window widths here are the viewport width without a classic scrollbar; the inset is 40 px from 1024 px.

#### Scenario: Dashboards at five widths

- **GIVEN** Dashboards with ten dashboards
- **WHEN** it is shown at 1024, 1280, 1440, 1920 and 2560 px
- **THEN** the grid has 2, 3, 3, 5 and 5 columns, the cards are 456, 378.67, 432, 342.4 and 470.4 px wide, and the gap is 32 px between columns and 48 px between rows

#### Scenario: Sources at five widths

- **GIVEN** Sources with ten sources
- **WHEN** it is shown at 1024, 1280, 1440, 1920 and 2560 px
- **THEN** the grid has 2, 3, 4, 5 and 5 columns, the cards are 460, 384, 322, 348.8 and 476.8 px wide, and the gap is 24 px both ways

#### Scenario: Five columns at most

- **WHEN** Dashboards or Sources is shown at 2560 px
- **THEN** the grid has five columns, not seven, and the cards fill the row from 40 px to 2520 px

### Requirement: The cap follows the gap

The cap of five columns SHALL be one named custom property with a comment that no token carries it, and the column minimum SHALL be derived from it and the gap (a fifth of the room after four gaps), never a fixed width. Below 320 px of room the grid SHALL be one column as wide as the room, with no horizontal scroll.

#### Scenario: One column at the narrowest

- **WHEN** either page is shown in a 320 px window
- **THEN** the grid has one column that fits the window (the inset is 16 px) and the page has no horizontal scroll

### Requirement: The row above and the empty states stay

The toolbar row of Dashboards and Sources SHALL stay left-aligned on the inset line at every width. An `EmptyState` of either page (no data, "No dashboards found") SHALL stay centred between the insets; the loading line and the error Notice SHALL stay at the left.

#### Scenario: The row above stays

- **WHEN** Dashboards is shown at 2560 px
- **THEN** the search field starts 40 px from the left edge, is 320 px wide, and the count and Sort follow it as at 1280 px

#### Scenario: Empty states

- **GIVEN** no dashboard, or a search with no hit
- **WHEN** Dashboards is shown at 1920 px
- **THEN** the `EmptyState` is centred between 40 px and 1880 px
