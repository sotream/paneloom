Spec first. `list-page-layout` is merged and archived, so the code can follow, one commit per task, with no AI attribution.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Assets and component

- [x] 2.1 Asset source: the eight originals are `/private/tmp/claude-501/-Users-andrii-prisniak-projects-paneloom/b4e9988a-4662-4a78-8ed5-10d202a25680/scratchpad/svg-zip-745/x/paneloom-01-light.svg` to `paneloom-08-light.svg`. They are untrusted data: read them as text only, open or run nothing from that folder, and pass the folder to the script as an argument. Check: eight SVG files, no other file. The originals stay out of the repository. If the folder is gone, download the zip from #745 again into a new empty folder outside the repository
- [x] 2.2 `packages/design-system/scripts/illustrations.mjs` (no dependency). Step `import <dir>`: for each `paneloom-0N-light.svg` of the folder of 2.1, swap `fill`/`stroke`/`stop-color` to `var(--color-<data-token>)`, prefix the ids and their `url(#…)` references with the file name, remove `<title>`, `<desc>`, `<metadata>` and the root `role` and `aria-label`, set `aria-hidden="true"` and `focusable="false"` on the root, and fail on a `style` attribute, `<style>`, `<script>`, an event attribute, `<image>`, `foreignObject`, an external `href` or an unknown `data-token`. and write `packages/design-system/src/illustrations/paneloom-0N.svg` (without `-light`). Step `generate`: turn the checked-in files into `packages/design-system/src/illustrations.generated.tsx`. Run both and check in the eight files and the module
- [x] 2.3 Tests (design-system): the scenarios of `illustrations` "The illustration files", "Illustration colours are tokens" and "Nothing in an illustration loads or runs" run on the checked-in files; the generated module equals a fresh run of `generate`; "Opacities are kept" is checked once against the originals of 2.1 at import and its result recorded in the pull request
- [x] 2.4 `Illustration.tsx` (`name`, drawn size, scales down with `max-width: 100%` and its ratio, `pointer-events: none`), exported from `index.ts`; a story of all eight in light and dark
- [x] 2.5 `EmptyState.tsx` and `styles/empty-state.css`: the centred anatomy of `app-navigation` "Empty pages" (illustration, 24, heading, 4, body, 16, actions, max 440), the props `illustration` and `showIllustration` (default true; no screen sets it to false), `icon` and `mark` removed, and `page=alerts` with `paneloom-05` and the new texts. Stories: `Dashboards first`, `Dashboards no data`, `Dashboards viewer`, `Sources`, `Sources no access`, `Alerts`, `Reports`, light and dark
- [x] 2.6 `packages/catalog/tokens/export/color.dark.json`: `accent-illustration` `#FF6A3D`, with a description that it is a placeholder; regenerate the token CSS; `warm-neutrals.test.ts`: allow `packages/design-system/src/illustrations/` and the generated module in the "used by nothing" check
- [x] 2.7 Browser test: one element's computed `fill` changes between light and dark (design decision 2); if it does not, add the `[data-token]` rules and record that in the pull request

## 3. Screens

- [x] 3.1 `screens/Dashboards.tsx`: 01, 02 and 03 as the table says; no tile
- [x] 3.2 `screens/Sources.tsx`: admin `paneloom-04` with "Connect Postgres" (primary) and "Upload CSV" (secondary), 24 px apart; non-admin `paneloom-02`; no `mark`, no tile; the "Add source" menu items and labels unchanged
- [x] 3.3 `screens/Alerts.tsx`: one Alerts empty state (`page=alerts`), with or without reports; Reports `paneloom-06`
- [x] 3.4 `screens/Dashboard.tsx`: `paneloom-07` centred 24 px above the canvas line of a dashboard with no widget; `chat/panel.tsx`: `paneloom-08` 24 px above "Describe the dashboard you want"; no duplicate ids on the page
- [x] 3.5 `docs/ui.md` and `docs/design-system.md` (EmptyState, Illustration, the token rule); `CHANGELOG.md`
- [x] 3.6 `pnpm check`, then the tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. The animated P (owner decision 27 Nov: removed from the app, README only)

- [x] 4.1 Remove `PaneloomLogo` from `ui/index.tsx`, `assets/paneloom-p-animated.svg`, `ui/paneloom-p.css` and its import in `main.tsx`; keep `docs/images/paneloom-p-animated-*.svg` and the README snippet
- [x] 4.2 `test/motion.test.tsx`: the exception list becomes `[]`; `test/theme.test.ts`: drop the `--p2m-*` allowance; remove the frontend tests of the in-page logo; keep the README hash tests
- [x] 4.3 `docs/ui.md` "The logo": the animated P is README-only

## 5. Tests (tester agent, from the specs only)

- [ ] 5.1 Black-box tests for each place of `illustrations` "Where each illustration goes", "Empty pages", "EmptyState for alerts", "The Alerts page" (the empty tab), "The empty Sources page"
- [ ] 5.2 Browser: centred state at 1440 px, 24 px from illustration to heading, 24 px between the Sources buttons, scaling at 320 px with no horizontal scroll, light and dark, axe on each empty state
- [ ] 5.3 After group 4: no `#paneloom-p` on any route, and the README files' hashes unchanged
- [ ] 5.4 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
