## 1. This change

- [ ] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; Figma is read-only; her text is the authority.

- [ ] 2.1 Design system: add `illustrations/paneloom-09.svg` (the issue's attachment, tokens, ids prefixed, `aria-hidden`), `Illustration` accepts `paneloom-09`, an `EmptyState` story "Not found" in light and dark; the illustration checks (files, ids, tokens, no script) cover nine files
- [ ] 2.2 Frontend: `NotFound.tsx` with `kind` `page`, `dashboard`, `source` and her texts, secondary button, second sentence on a new line; use it in `App.tsx` (wrong address and the Settings tab the role cannot open), `Dashboard.tsx` (`404` and `gone`) and `SourceOverview.tsx`; remove the old strings
- [ ] 2.3 Check the top bar: no current link for a wrong address, Dashboards and Sources for the others (add a test if none covers it)
- [ ] 2.4 `docs/ui.md`, `CHANGELOG.md`; `pnpm check`

## 3. Tests (tester agent, from the specs only)

Every brief: `pnpm -r typecheck`; a clean build before browser runs; run ALL backend `tester-*.integration.test.ts` files (not only a new one) and the frontend suites with `A11Y_BROWSER` set, which skip silently without it; look for orphaned `cli.js serve` processes.

- [ ] 3.1 Each of the three screens: every string verbatim, the line break, one `h1` with focus, the illustration `paneloom-09` `aria-hidden`, the button secondary and its target
- [ ] 3.2 A Settings tab the role cannot open and `#/nope` show the same screen; a deleted and a no-access dashboard (and source) give identical text and markup
- [ ] 3.3 The top bar: no `aria-current` for a wrong address, Dashboards for a dashboard, Sources for a source; a dashboard deleted while open shows the dashboard text
- [ ] 3.4 `paneloom-09` file checks (viewBox 440 × 240, tokens only, no script, ids prefixed), 320 and 1280 px, light and dark, axe
