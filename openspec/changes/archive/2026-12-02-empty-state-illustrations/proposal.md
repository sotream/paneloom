## Why

In issue #745 the designer gave every empty state an illustration and a centred layout, and changed some copy and button labels. Her comment there removes the P mark: the `mark` prop added in #739 and the `database` tile for non-admins both go, replaced by the illustrations. This builds on the layout of `list-page-layout` (#744).

## What Changes

- `EmptyState` is centred and at most 440 px wide: the illustration (440×240), then 24 px, then the heading, the body (one or two lines, `text-muted`) and the actions. The 48 px icon tile is removed, and so are the `icon` and `mark` props. A new prop, `showIllustration` (default true), is kept for a later empty state inside a panel or a widget. No screen of the MVP sets it to false: the illustration is always shown, scaled down in a narrow container.
- Eight illustrations from the designer (`paneloom-01` to `paneloom-08`, the current zip on #745, which matches Figma) go into `packages/design-system/src/illustrations/`. They are drawn inline by a new `Illustration` component. Every colour becomes `var(--color-<token>)`, taken from the element's `data-token`. Opacities are kept, each drawing is `aria-hidden`, and nothing loads from another origin. Sizes: 01 to 06 are 440×240, 07 (empty canvas) 720×320, 08 (Ask AI) 240×160.
- The illustrations go here: Dashboards (01 can create, 02 no source, 03 viewer), Sources (04 admin, 02 no access), Monitoring → Alerts (05), Monitoring → Reports (06), the empty dashboard canvas (07, 720×320) and the empty Ask AI panel (08, 240×160).
- New copy:
  - Sources buttons: "Connect Postgres" (primary) and "Upload CSV" (secondary), 24 px apart.
  - Monitoring → Alerts: "No alerts yet", the body "Alerts start from a widget: …", and "Open dashboards" (secondary). This one state replaces the two variants we have today.
  - Monitoring → Reports: "No reports yet" and "New report", with the body as today.
  - The Sources line from #521 stays.
  - The "Add source" menu on Sources keeps its items and labels (CSV file, PostgreSQL, MySQL or MariaDB).
- `accent-illustration` gets the dark placeholder `#FF6A3D` in `color.dark.json`. The dark theme uses the token values only; the designer tunes it later. The illustration files may now reference it, and nothing else may.
- **The animated P leaves the app.** The first-run Sources state was the only place it was drawn (`animated-logo`, `source-screens` "First-run logo"). The designer's decision removes it there. The owner decided on 27 Nov: remove it from the app and keep only the README picture. This delta removes the in-page asset, its stylesheet and the requirements about it.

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

`list-page-layout` is archived, and this change's text of "Empty pages" and "The Alerts page" starts from the current specs. There is no ordering constraint with `settings-page-layout` or `settings-activity-log`: `settings-page-layout` modifies other requirements of `app-navigation`.

## Impact

- `packages/design-system`: `EmptyState.tsx`, `styles/empty-state.css`, the new `Illustration.tsx` and `src/illustrations/*.svg`, `index.ts`, stories.
- `packages/frontend`: `screens/Dashboards.tsx`, `screens/Sources.tsx`, `screens/Alerts.tsx`, `screens/Dashboard.tsx` (the canvas line), `chat/panel.tsx` (the empty panel). Removed: `ui/index.tsx` `PaneloomLogo`, `assets/paneloom-p-animated.svg`, `ui/paneloom-p.css`, the motion-test exception, and the `--p2m-*` allowance of the theme test.
- `packages/catalog/tokens/export/color.dark.json`, `packages/catalog/test/warm-neutrals.test.ts`.
- `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`.
- No API change.

## Decisions

- Owner, 27 Nov: the animated P is removed from the app and kept only in the README (task group 4).
- Designer, 1 Dec (#745):
  - `showIllustration` hides nothing in the MVP; the prop stays for later.
  - One Alerts empty state, the same whether or not reports exist.
  - The "Add source" menu items on Sources keep their labels.
  - The zip on #745 is the current version and matches Figma. Every colour has a `data-token`; dark theme by token values only.

## Out of scope

- The source select of Ask AI with "Upload CSV…" and "Connect Postgres…" actions is #759, a change of its own.
