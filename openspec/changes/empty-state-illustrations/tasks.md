Spec first. The code follows after `list-page-layout` is merged, one commit per task, with no AI attribution. Group 4 waits for the owner (proposal, open question 1). Archive after `list-page-layout`.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Assets and component

- [ ] 2.1 Asset delivery: the owner (or an agent on his `gh` session) downloads `paneloom-empty-states-light.zip` from #745 into a new empty folder outside the repository. Unpack it there and check it: eight SVG files, no other file types, no script. The originals stay out of the repository
- [ ] 2.2 `packages/design-system/scripts/illustrations.mjs` (no dependency): for each original, swap `fill`/`stroke`/`stop-color` to `var(--color-<data-token>)`, prefix the ids and their `url(#…)` references with the file name, remove `<title>`, `<desc>` and `<metadata>`, set `aria-hidden="true"` and `focusable="false"` on the root, and fail on a `style` attribute, `<style>`, `<script>`, an event attribute, `<image>`, `foreignObject`, an external `href` or an unknown `data-token`. Write `src/illustrations/paneloom-0N.svg` and `src/illustrations.generated.tsx`
- [ ] 2.3 Tests (design-system): the scenarios of `illustrations` "The illustration files", "Illustration colours are tokens" and "Nothing in an illustration loads or runs" run on the checked-in files; the generated module equals a fresh run of the script
- [ ] 2.4 `Illustration.tsx` (`name`, drawn size, scales down with `max-width: 100%` and its ratio, `pointer-events: none`), exported from `index.ts`; a story of all eight in light and dark
- [ ] 2.5 `EmptyState.tsx` and `styles/empty-state.css`: the centred anatomy of `app-navigation` "Empty pages" (illustration, 24, heading, 4, body, 16, actions, max 440), the props `illustration` and `showIllustration` (default true), `icon` and `mark` removed, and `page=alerts` with `paneloom-05` and the new texts. Stories: `Dashboards first`, `Dashboards no data`, `Dashboards viewer`, `Sources`, `Sources no access`, `Alerts`, `Reports`, light and dark
- [ ] 2.6 `packages/catalog/tokens/export/color.dark.json`: `accent-illustration` `#FF6A3D`, with a description that it is a placeholder; regenerate the token CSS; `warm-neutrals.test.ts`: allow `packages/design-system/src/illustrations/` and the generated module in the "used by nothing" check
- [ ] 2.7 Browser test: one element's computed `fill` changes between light and dark (design decision 2); if it does not, add the `[data-token]` rules and record that in the pull request

## 3. Screens

- [ ] 3.1 `screens/Dashboards.tsx`: 01, 02 and 03 as the table says; no tile
- [ ] 3.2 `screens/Sources.tsx`: admin `paneloom-04` with "Connect Postgres" (primary) and "Upload CSV" (secondary), 24 px apart; non-admin `paneloom-02`; no `mark`, no tile
- [ ] 3.3 `screens/Alerts.tsx`: one Alerts empty state (`page=alerts`), with or without reports; Reports `paneloom-06`
- [ ] 3.4 `screens/Dashboard.tsx`: `paneloom-07` centred 24 px above the canvas line of a dashboard with no widget; `chat/panel.tsx`: `paneloom-08` 24 px above "Describe the dashboard you want"; no duplicate ids on the page
- [ ] 3.5 `docs/ui.md` and `docs/design-system.md` (EmptyState, Illustration, the token rule); `CHANGELOG.md`
- [ ] 3.6 `pnpm check`, then the tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. The animated P (waits for the owner, open question 1)

- [ ] 4.1 Remove `PaneloomLogo` from `ui/index.tsx`, `assets/paneloom-p-animated.svg`, `ui/paneloom-p.css` and its import in `main.tsx`; keep `docs/images/paneloom-p-animated-*.svg` and the README snippet
- [ ] 4.2 `test/motion.test.tsx`: the exception list becomes `[]`; `test/theme.test.ts`: drop the `--p2m-*` allowance; remove the frontend tests of the in-page logo; keep the README hash tests
- [ ] 4.3 `docs/ui.md` "The logo": the animated P is README-only

## 5. Tests (tester agent, from the specs only)

- [ ] 5.1 Black-box tests for each place of `illustrations` "Where each illustration goes", "Empty pages", "EmptyState for alerts", "The Alerts page" (the empty tab), "The empty Sources page"
- [ ] 5.2 Browser: centred state at 1440 px, 24 px from illustration to heading, 24 px between the Sources buttons, scaling at 320 px with no horizontal scroll, light and dark, axe on each empty state
- [ ] 5.3 After group 4: no `#paneloom-p` on any route, and the README files' hashes unchanged
- [ ] 5.4 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester
