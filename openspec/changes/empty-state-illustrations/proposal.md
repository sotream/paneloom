## Why

In issue #745 the designer gave every empty state an illustration and a centred layout, and changed some copy and button labels. Her comment there removes the P mark: the `mark` prop added in #739 and the `database` tile for non-admins both go, replaced by the illustrations. This builds on the layout of `list-page-layout` (#744).

## What Changes

- `EmptyState` is centred and at most 440 px wide: the illustration (440×240), then 24 px, then the heading, the body (one or two lines, `text-muted`) and the actions. The 48 px icon tile is removed, and so are the `icon` and `mark` props. A new prop, `showIllustration` (default true), hides the illustration in narrow places.
- Eight illustrations from the designer (`paneloom-01` to `paneloom-08`) go into `packages/design-system/src/illustrations/`. They are drawn inline by a new `Illustration` component. Every colour becomes `var(--color-<token>)`, taken from the element's `data-token`. Opacities are kept, each drawing is `aria-hidden`, and nothing loads from another origin.
- The illustrations go here: Dashboards (01 can create, 02 no source, 03 viewer), Sources (04 admin, 02 no access), Monitoring → Alerts (05), Monitoring → Reports (06), the empty dashboard canvas (07, 720×320) and the empty Ask AI panel (08, 240×160).
- New copy:
  - Sources buttons: "Connect Postgres" (primary) and "Upload CSV" (secondary), 24 px apart.
  - Monitoring → Alerts: "No alerts yet", the body "Alerts start from a widget: …", and "Open dashboards" (secondary). This one state replaces the two variants we have today.
  - Monitoring → Reports: "No reports yet" and "New report", with the body as today.
  - The Sources line from #521 stays.
- `accent-illustration` gets the dark placeholder `#FF6A3D` in `color.dark.json`. The illustration files may now reference it, and nothing else may.
- **The animated P leaves the app.** The first-run Sources state was the only place it was drawn (`animated-logo`, `source-screens` "First-run logo"). The designer's decision removes it there. This delta removes the in-page asset, its stylesheet and the requirements about it, and keeps the README picture. **This part waits for the owner** (open question 1).

## Capabilities

### New Capabilities

- `illustrations`: the files, the token rule, the "nothing loads or runs" rule, the `Illustration` component, and where each illustration goes.

### Modified Capabilities

- `app-navigation`: "Empty pages" (built on `list-page-layout`'s text).
- `alert-components`: "EmptyState for alerts".
- `alerts-screens`: "The Alerts page" (built on `list-page-layout`'s text).
- `source-screens`: "The empty Sources page"; removed "First-run logo".
- `theme-tokens`: "accent-illustration is illustration-only".
- `animated-logo`: "The logo assets", "Where it must not be"; removed "The logo stylesheet", "CSP-safe in the page", "Inline once on the first-run screen", "Accessibility of the logo", "Reduced motion", "The literal-timing exception", "A self-contained build".

## Archive order

`app-navigation` "Empty pages" and `alerts-screens` "The Alerts page" are also modified by `list-page-layout`. This change's text starts from that change's text, so archive it **after `list-page-layout`**.

## Impact

- `packages/design-system`: `EmptyState.tsx`, `styles/empty-state.css`, the new `Illustration.tsx` and `src/illustrations/*.svg`, `index.ts`, stories.
- `packages/frontend`: `screens/Dashboards.tsx`, `screens/Sources.tsx`, `screens/Alerts.tsx`, `screens/Dashboard.tsx` (the canvas line), `chat/panel.tsx` (the empty panel). Removed if the owner agrees: `ui/index.tsx` `PaneloomLogo`, `assets/paneloom-p-animated.svg`, `ui/paneloom-p.css`, the motion-test exception, and the `--p2m-*` allowance of the theme test.
- `packages/catalog/tokens/export/color.dark.json`, `packages/catalog/test/warm-neutrals.test.ts`.
- `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`.
- No API change.

## Open questions

1. **Animated P (owner).** With no P mark in the empty state, the animated logo has no place left in the app. Do we remove the in-page animated P and keep it only in the README, as this delta does? Or should it move somewhere else (and where)? Until you answer, task group 4 does not start.
2. **Source picker labels (designer).** She asks for "Connect Postgres" and "Upload CSV" on the actions of the source SelectMenu ("Connect database…", "Upload CSV…" today). The app has no such menu: the Ask AI source picker is a plain select with no add actions, and with no source an admin gets the "Add source" menu (CSV file, PostgreSQL, MySQL or MariaDB). Is that SelectMenu a planned #523 screen, and should the "Add source" menu items keep their labels?
3. **`showIllustration` (designer).** Which places or window widths hide the illustration? Until she says, the app always shows it and only scales it down in narrow containers.
4. **The Alerts empty state (designer, to confirm).** Her one Alerts empty state replaces today's two: "No alerts or reports yet" with a button, and "No alerts yet" with no button when reports exist. We assume the new state shows the same text and button whether or not reports exist.
5. **SVG files (owner).** The zip on #745 is not downloaded yet. Task 2.1 needs it fetched with your `gh` session and checked in.
