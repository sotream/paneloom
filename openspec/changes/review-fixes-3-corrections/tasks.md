## 1. Spec

- [x] 1.1 This change (proposal, tasks, deltas), approved by the owner

## 2. Design system (label `design-system` on the pull request)

- [x] 2.1 `EmptyState` `icon` optional: no tile when absent (completes `review-fixes-3` 3.4, design-system part); test and story `WithoutIcon`
- [x] 2.2 Icon-only `ShowQuery` passes `tooltip="Show query"` to its `IconButton`; test in `tooltip.test.tsx`; the `ariaLabel` doc says "Show query for Leads"

## 3. Frontend

- [x] 3.1 Sources first run: no tile; "Connect database" (primary) and "Upload CSV file", side by side; tests in `sources.test.tsx` and `paneloom-logo.test.tsx` (completes `review-fixes-3` 3.4)
- [x] 3.2 Dashboards, an editor who is not an admin, with no source: "No data yet" and the new line, no button; test
- [x] 3.3 `relativeTime` under a minute: "just now"; tests
- [x] 3.4 Show query accessible name "Show query for <title>" (`canvas/index.tsx`); every frontend test that names it
- [x] 3.5 Copy SQL: `variant="ghost"`, size `sm`, the `copy` icon (completes `review-fixes-3` 7.3); test
- [x] 3.6 Inspector SQL: `white-space: pre`, no mid-word break, sideways scroll with an edge shadow, `role="region"`, `tabindex="0"`, `aria-label="Query text"`; CSS and DOM tests (`review-css.test.ts`, `query-tab.test.tsx`)

## 4. Closing

- [ ] 4.1 `pnpm check`, `pnpm build`, a11y and layout checks, the tester's browser suites with `A11Y_BROWSER`; the tester lines that change are listed in the pull request
- [ ] 4.2 `docs/ui.md` and `CHANGELOG.md` where they name the changed texts
