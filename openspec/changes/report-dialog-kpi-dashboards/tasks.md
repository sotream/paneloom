Spec first. The code follows in pull requests after approval, one commit per task. Every implementation and tester brief includes `pnpm -r typecheck` (vitest does not typecheck), the Node 26 PATH prefix, and a clean build before any browser run. Dates come from `formatDay` / `formatDayTime` of `date-formats` (`one-date-format`), not a local helper. No prompt text change and no billed run. No change to the backend or to a data source.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Design system

- [ ] 2.1 `SearchableSelect` / `SelectMenu`: the `note` prop, pinned under the search row; `aria-describedby` on the combobox; styles in `combobox.css` with the named properties; stories in light and dark (short list, long list)
- [ ] 2.2 `SelectMenu`: pin the `actions` block at the bottom outside the scrolling list, the divider above it; list height 256 px for the list only; keys unchanged (ArrowDown from the last option reaches the first action); stories with 30 options and actions
- [ ] 2.3 Unit and browser checks of the above (the existing source picker and Time zone menus unchanged without `note`); `CHANGELOG.md`; a11y checks
- [ ] 2.4 `pnpm -r typecheck`, scoped tests of `packages/design-system`

## 3. Frontend

- [ ] 3.1 `SelectInput` of `src/ui`: pass `note` through to `SearchableSelect`
- [ ] 3.2 `report-dialog.tsx`: Dashboard as the searchable select from `GET /dashboards` (edit level, a `KpiCard` in `layout`), `GET /sources` for the source name, rows, trigger, note, no-match text, preselect the first; read-only Dashboard unchanged; dates by `formatDay` ("4 Dec" / "4 Dec 2025"), the time added to identical rows (row and trigger); the read-only "No dashboards with KPI cards" state (no menu, the line, Create disabled)
- [ ] 3.3 No-KPI state: the line in place of Cards, "Create report" disabled; a saved report that lost its last card: the line, Save as usual, no line when in `no_widgets`; "Choose cards" starts from `report.widgetIds` minus ids that are not `KpiCard`s and saves only valid ids (the `not_reportable` bug); "Email report…" stays enabled in the dashboard menu (no change in `dashboard-header.tsx`, a test that it stays)
- [ ] 3.4 No-channel state: the warning Notice (titles, admin link to `#/settings/webhooks`, editor text), Email and Webhooks hidden, Create / Save `aria-disabled` with the Tooltip "Nothing can send this report", the "Add at least one address or one webhook" error only with a channel; Notice first, `report.warnings` hidden while shown, paused / error Notices stay, Send test `aria-disabled` with the same Tooltip, Preview email enabled; texts into `job-texts.ts`
- [ ] 3.5 Component tests for 3.2-3.4; `pnpm -r typecheck`, scoped frontend tests
- [ ] 3.6 Source picker in Ask AI: check that its actions are pinned after 2.2 (no code change expected)

## 4. Tester (black-box, from the spec only)

- [ ] 4.1 Scenarios of "The Dashboard select": the filter, order, rows, trigger, duplicate names, identical rows with the time (row, trigger, search, another year), the no-KPI read-only state (no menu by click, Enter, ArrowDown), pinned line while scrolling, no match, read-only cases, no per-row `GET /dashboards/{id}`
- [ ] 4.2 Scenarios of "The cards of a dashboard with no KPI card" and "When nothing can send the report" (admin and editor, new and saved, one channel only, tooltip by hover and by keyboard, the error rule, Notice order, warnings hidden, Send test disabled and Preview enabled, a saved report that lost its last card, the `no_widgets` case without the line, the deleted-card save with no 422)
- [ ] 4.3 Scenarios of "The pinned note and pinned actions" and the kept scenarios of the modified requirements, with `A11Y_BROWSER` set (browser suites skip silently), light and dark, 1440 px and 375 px
- [ ] 4.4 A clean build before the browser runs, ALL backend `tester-` files run (not only the new ones); `pnpm -r typecheck`; stop any service started, check `ps` for orphan `cli.js serve` of the worktree
