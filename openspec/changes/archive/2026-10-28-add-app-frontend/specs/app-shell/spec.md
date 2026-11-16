## ADDED Requirements

Scenarios render `App` from `@paneloom/frontend` with Testing Library in jsdom. `API` is a fake `fetch` that records every call (method, path, headers, body) and answers from a table of `{ method, path } -> { status, body }`; an unlisted call answers `404` `{ "error": "not_found" }`. `STORE` is a `Map`-backed `Storage`. `T` is a token. `SRC` is the source view `{ id: "s1", key: "crm", name: "CRM", type: "postgres", createdAt: "2026-10-01T10:00:00.000Z" }`. `D` is `packages/catalog/fixtures/v1/crm-overview.json`. `go(hash)` sets `location.hash`.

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

Without a token in `storage` under the key `paneloom.token` the app SHALL show a `main` landmark with the heading "Sign in", a field labelled "Access token" (`type="password"`, `autocomplete="off"`) and a button "Sign in". Submitting SHALL call `GET /api/v1/session` with `Authorization: Bearer <value>`. On `200` the token SHALL be stored in `sessionStorage` semantics (the injected `storage`) and the app SHALL go to the first screen (`#/sources` when the source list is empty, otherwise `#/build`). On `401` an element with `role="alert"` SHALL say "That token was not accepted." and nothing SHALL be stored. On a network failure the alert says "The server could not be reached." Any `401` answer from any later call SHALL clear the token and show the sign-in screen with the alert "Your session ended. Sign in again." The token SHALL never appear in the DOM, the URL, a log, or `localStorage`. "Sign out" in the navigation SHALL clear the token and show sign-in.

#### Scenario: Good token

- **GIVEN** `API` answers `GET /api/v1/session` `200` for `T` and `GET /api/v1/sources` `{ "sources": [] }`
- **WHEN** the user types `T` into "Access token" and presses "Sign in"
- **THEN** the call carried `Bearer T`, `STORE` holds `paneloom.token` `T`, and the heading "Sources" is shown with the first-run text of `source-screens`

#### Scenario: Bad token

- **GIVEN** `API` answers `401`
- **WHEN** the user signs in with `x`
- **THEN** the alert "That token was not accepted." is shown, `STORE` is empty

#### Scenario: Session ends

- **GIVEN** a signed-in app and `API` answering `401` to `GET /api/v1/sources`
- **WHEN** the sources screen loads
- **THEN** `STORE` is empty and the sign-in screen shows "Your session ended. Sign in again."

#### Scenario: Token stays out of sight

- **WHEN** the user has signed in with `T`
- **THEN** `document.body.innerHTML`, `location.href` and `localStorage` do not contain `T`

#### Scenario: Sign out

- **WHEN** the user presses "Sign out"
- **THEN** `STORE` is empty and the sign-in screen is shown

### Requirement: Layout, navigation and routing

Signed in, the app SHALL render a `nav` with the accessible name "Main" holding the links "Build" (`#/build`), "Dashboards" (`#/dashboards`), "Sources" (`#/sources`), "Settings" (`#/settings`) and the button "Sign out"; the link of the current screen has `aria-current="page"`. Each screen SHALL render exactly one `main` landmark with one `h1`; after a route change the `h1` SHALL receive focus (`tabIndex=-1`). An unknown hash SHALL show a screen with the heading "Page not found" and a link "Go to Build". `#/` and an empty hash SHALL go to `#/build`, or to `#/sources` when there is no source. A "Skip to content" link SHALL be the first focusable element and move focus to `main`.

#### Scenario: Navigation

- **GIVEN** a signed-in app
- **WHEN** the user follows each link of "Main"
- **THEN** the `h1` is "Build", "Dashboards", "Sources", "Settings" in turn, has focus, and the followed link has `aria-current="page"`

#### Scenario: Unknown route

- **WHEN** `go("#/nope")`
- **THEN** the heading "Page not found" and the link "Go to Build" are shown

#### Scenario: Landmarks

- **WHEN** every screen is rendered in turn
- **THEN** each has one `main`, one `h1`, one `nav` named "Main", and the first tab stop is "Skip to content"

### Requirement: Accessibility, themes and responsiveness

Every interactive element SHALL be reachable and operable by keyboard with a visible focus style; every form field SHALL have a programmatic label; status text that changes without a navigation (loading, saved, built) SHALL be in an element with `role="status"` and failures in `role="alert"`; no meaning SHALL be carried by colour alone. `src/theme.css` SHALL define the colour variables for light and for dark under `@media (prefers-color-scheme: dark)`, with a comment that it is interim, and text and background pairs of at least 4.5:1 contrast in both. The document SHALL have `lang="en"` and a viewport meta tag. At widths below 640 px the navigation SHALL collapse to a button "Menu" that toggles it (`aria-expanded`); no screen SHALL need horizontal scrolling of the page at 320 px width.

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

### Requirement: No external requests and a self-contained build

The built app SHALL make no request to another origin: no `http(s)://` or `//` URL in `index.html`, the CSS, or the JavaScript other than XML namespace constants of SVG (`http://www.w3.org/2000/svg`), no web font, no analytics, no CDN. Requests of the app SHALL be to relative `/api/v1/...` paths only.

#### Scenario: Built files

- **WHEN** `vite build` has run and `dist` is searched for `https?://` and `//` URLs
- **THEN** the only match is the SVG namespace, and `index.html` references only relative `/assets/` files and `/favicon.svg`

#### Scenario: Requests

- **WHEN** every scenario of this change ran with the recording `API`
- **THEN** every recorded path starts with `/api/v1/`
