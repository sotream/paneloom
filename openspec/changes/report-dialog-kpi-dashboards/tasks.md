Spec first. The code follows in pull requests after approval, one commit per task. Every implementation and tester brief includes `pnpm -r typecheck` (vitest does not typecheck), and the Node 26 PATH prefix. No prompt text change and no billed run. No change to the backend or to a data source.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Design system

- [ ] 2.1 `SearchableSelect` / `SelectMenu`: the `note` prop, pinned under the search row; `aria-describedby` on the combobox; styles in `combobox.css` with the named properties; stories in light and dark (short list, long list)
- [ ] 2.2 `SelectMenu`: pin the `actions` block at the bottom outside the scrolling list, the divider above it; list height 256 px for the list only; keys unchanged (ArrowDown from the last option reaches the first action); stories with 30 options and actions
- [ ] 2.3 Unit and browser checks of the above (the existing source picker and Time zone menus unchanged without `note`); `CHANGELOG.md`; a11y checks
- [ ] 2.4 `pnpm -r typecheck`, scoped tests of `packages/design-system`

## 3. Frontend

- [ ] 3.1 `SelectInput` of `src/ui`: pass `note` through to `SearchableSelect`
- [ ] 3.2 `report-dialog.tsx`: Dashboard as the searchable select from `GET /dashboards` (edit level, a `KpiCard` in `layout`), `GET /sources` for the source name, rows, trigger, note, no-match text, preselect the first; read-only Dashboard unchanged; the date helper "Dec 4" / "Dec 4, 2025"
- [ ] 3.3 No-KPI state: the line in place of Cards, "Create report" disabled; "Email report…" stays enabled in the dashboard menu (no change in `dashboard-header.tsx`, a test that it stays)
- [ ] 3.4 No-channel state: the warning Notice (titles, admin link to `#/settings/webhooks`, editor text), Email and Webhooks hidden, Create / Save `aria-disabled` with the Tooltip "Nothing can send this report", the "Add at least one address or one webhook" error only with a channel; texts into `job-texts.ts`
- [ ] 3.5 Component tests for 3.2-3.4; `pnpm -r typecheck`, scoped frontend tests
- [ ] 3.6 Source picker in Ask AI: check that its actions are pinned after 2.2 (no code change expected)

## 4. Tester (black-box, from the spec only)

- [ ] 4.1 Scenarios of "The Dashboard select": the filter, order, rows, trigger, duplicate names, pinned line while scrolling, no match, read-only cases, no per-row `GET /dashboards/{id}`
- [ ] 4.2 Scenarios of "The cards of a dashboard with no KPI card" and "When nothing can send the report" (admin and editor, new and saved, one channel only, tooltip by hover and by keyboard, the error rule)
- [ ] 4.3 Scenarios of "The pinned note and pinned actions" and the kept scenarios of the modified requirements, with `A11Y_BROWSER` set (browser suites skip silently), light and dark, 1440 px and 375 px
- [ ] 4.4 `pnpm -r typecheck`; stop any service started, check `ps` for orphan `cli.js serve` of the worktree
