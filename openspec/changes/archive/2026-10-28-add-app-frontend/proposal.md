## Why

Task group 6 of `docs/spec.md` (section 9) is the app. Its backend half (6a, `add-app-backend`) is merged and serves a documented HTTP API. This change is the other half, 6b: the screens a person uses to connect a source or upload a CSV, look at the data, describe a dashboard in words, see it assemble widget by widget, edit one widget, read the query behind every number, undo an AI change, and see where their data goes.

Group 5 (the design-system package) waits for the designer's Figma components and the token decision. This change does not wait for it: the app is built from small plain React components and an interim stylesheet, behind one boundary (`src/ui/`) that group 5 replaces component by component. Nothing here pretends to be the designed look.

Everything is checkable without a browser binary: the screens are rendered by Testing Library in jsdom against an injected `fetch`, and the built files are served and inspected over HTTP.

## What Changes

- `@paneloom/frontend` becomes a single-page app: sign-in, sources, data overview, build (chat plus canvas), dashboards list, settings. Hash routing, no router library.
- A `DashboardCanvas` in the frontend that renders any valid dashboard description with the five catalog components, in every state of spec section 7, without a chart library (SVG written here).
- `@paneloom/backend` serves the built app (`GET /`, `/assets/*`) with security headers, from `STATIC_DIR`; the Dockerfile builds the frontend into the image.
- New workspace edge `frontend -> catalog` (types and layout constants only). New exact-pinned dev dependencies of the frontend for tests: `jsdom`, `@testing-library/react`, `@testing-library/user-event`. No new runtime dependency.
- `docs/ui.md` (screens, states, accessibility, how group 5 swaps components) and a row for `STATIC_DIR` in `docs/configuration.md`.

## Capabilities

### New Capabilities

- `app-shell`: package, entry, routing, sign-in, layout, accessibility, themes, no external requests.
- `static-serving`: how the backend serves the app and with which headers.
- `source-screens`: connect, upload, list, delete, data overview.
- `build-flow`: describe, generate, clarification, partial and failed results, cancel.
- `canvas`: grid, widget components, per-widget states, filters.
- `widget-tools`: query view, point edit, undo, dashboards list.
- `settings-screen`: where data goes, sample values, hidden columns.

### Modified Capabilities

None of the earlier specs is edited. `app-shell` states the amended declared workspace edges (`frontend -> catalog`); `static-serving` adds a variable to `docs/configuration.md` and a step to the Dockerfile.

## Impact

- `packages/frontend`: new sources, tests, `public/favicon.svg`, tsconfig and vitest config.
- `packages/backend`: a static file handler and its tests; no change to any `/api/v1` route.
- `Dockerfile` (build stage builds the frontend, runtime image gets `/app/public`), CI unchanged in shape (`check` runs the frontend tests, `image` smoke test also fetches `/`).

## Out of scope

- The designed look, tokens from Figma, Storybook, the five designed components (group 5). Tailwind and shadcn primitives (section 3 names them; they come with group 5).
- OIDC, roles, API tokens, per-user anything.
- Server-side filtering by a `Filter` widget (no API for ad-hoc queries); streaming responses; dashboard rename and a full version browser; export; embedding package (`<DashboardCanvas>` as a published package is group 7).
- Internationalisation (English only), print styles.
