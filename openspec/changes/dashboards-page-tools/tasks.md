Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change, no billed run, read-only toward every data source. Every brief and every merge: `pnpm -r typecheck` (vitest does not typecheck); node from `~/.nvm/versions/node/v26.13.1/bin`.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 Backend: `layoutSummary` (`store.ts`) adds `title` to each `layout` item (the title or the Filter's label, absent when none); `GET /dashboards` order, paging and visibility unchanged; the OpenAPI document and the `api-contract` test follow; `DashboardSummary.layout` in `packages/frontend/src/types.ts`. `pnpm -r typecheck`.
- [x] 2.2 Design system: `SearchField` (32 px) (clear button, Escape, focus stays), a `quiet` look of `FilterTrigger` with its menu, `DashboardCard` `match`, the toolbar row spacing as a named custom property (`space-6` to the list) on Dashboards, Sources and the Activity tab, the `EmptyState` comment; the narrow layout of the row below 640 px (three lines); stories in both themes. `pnpm -r typecheck`.
- [x] 2.3 Frontend: `api.ts` reads every page of `GET /dashboards` (`next` until `null`); `router.ts` hash query for `dashboards` (`q`, `source`, `sort`) with replace-style navigation; `dashboard-search.ts` (words, matches, the match line, the sorts); `Dashboards.tsx` toolbar row, count, No results (the "Clear source" copy), "Other sources", the state after a rename (the card keeps its place until reload or a new sort), duplicate and delete. `pnpm -r typecheck`.
- [x] 2.4 `docs/design-system.md`, `CHANGELOG.md`, the API document; `pnpm check`; look for orphaned `cli.js serve` processes after the run.

- [x] 2.5 "Table" in place of "Data table": `widgetTitle` in `@paneloom/catalog`, the canvas `titleOf`, the chat `TYPE_NAME`, and the tests that pin the old name (grep `prompt-builder` and `packages/model` to confirm no prompt text carries it). `pnpm -r typecheck`.

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Search: placeholder, as you type, case, several words matching different things, name, source, widget title, widget type words ("KPI", "Line chart", "Bar chart", "Table", "Filter"), no accent folding, an empty and a spaces-only text.
- [ ] 3.2 Match line: "KPI: Revenue, Orders", two types joined with " · ", no line when the name or the source matched on its own, one line with an ellipsis, an untitled widget shown as its type.
- [ ] 3.3 Source and Sort: borderless at rest, `surface-hover` on hover and open, names and values, Source list A-Z after "All" and only sources with a visible dashboard, "Other sources" last (several unreadable sources, one choice, the card says "Another source"), hidden with one source, "Last updated" and "Name A–Z" orders and ties, search and source together.
- [ ] 3.4 Count and No results: "This source has no dashboards." with "Clear source"; "9 dashboards", "1 dashboard", "3 of 9 dashboards", `aria-live="polite"`; the toolbar stays; no illustration; the copy with the typed text; "Clear search" and "Clear search and source"; focus returns to the field; no toolbar and the empty page with no dashboard.
- [ ] 3.5 Clear button and Escape empty the field and keep the focus in it.
- [ ] 3.6 State: open a dashboard and Back, a reload, defaults absent from the address, a source id that is gone; typing adds no history entry.
- [ ] 3.7 Every dashboard: 230 dashboards read in two pages, count and search cover both, a failed second page shows the error and no partial list.
- [ ] 3.8 API: `layout[].title` present, absent for an untitled widget, visibility and order unchanged, `limit`/`offset`/`next` unchanged.
- [ ] 3.9 Layout: the toolbar row 32 px under the top bar, 24 px to the cards, the same 24 px on Sources and the Activity tab; the layout of the row at 1440, 800 and 600 px and at 390 px (search full width, Source left and Sort right, the count on its own line); light and dark; run the browser suites with A11Y_BROWSER set; `pnpm -r typecheck`; look for orphaned `cli.js serve` processes.
- [ ] 3.10 Rename: under "Last updated" the renamed card keeps its place and the focus is on its title; after a reload it is first. "Table" is the type name in the Ask AI rows (change and removal rows) and in an untitled widget's canvas title.
