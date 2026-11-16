## 1. Routes and shell

- [x] 1.1 `router.ts`: new routes, redirects from the old hashes, tests for every old and new shape
- [x] 1.2 Top bar: links with the 2 px active line (none on Settings), primary New dashboard on the right, theme toggle IconButton, account menu (name, role, token line, Settings, Sign out); narrow layout
- [x] 1.3 Theme toggle (moon/sun, tooltip, aria-label) with `localStorage` (guarded) and `data-theme`; System / Light / Dark in Settings -> General

## 2. Screens

- [x] 2.1 Settings with tabs (General, Data & privacy, Access tokens); the hash carries the tab
- [x] 2.2 `layout` and `widgetCount` in the dashboards list (backend, OpenAPI, test) and the grey thumbnail component with type icons and a story
- [x] 2.3 Dashboards page as cards (title, source, widget count, updated; hover; ⋯ on hover and focus as a sibling of the link); empty states ("Connect data first" linking to Sources)
- [x] 2.4 Dashboard page header: "‹ Dashboards", title, metadata row, ⋯ menu (Rename via `PUT`, Duplicate via `POST`, Copy link, Copy for AI, Version history, divider, Delete dashboard)

## 3. Widget header

- [x] 3.1 `WidgetShell`: sort icon, Show as table, divider, Show query, Edit; story; the layout check still passes

## 4. Page transitions

- [x] 4.1 Route content exit (fast) and enter (base, 4 px rise), moving underline (fast), theme cross-fade with View Transitions (fallback plain), reduced-motion variants (opacity only); a test that the shell does not remount on navigation

## 5. Docs and closing

- [ ] 5.1 `docs/ui.md`, `docs/api.md`, `docs/design-system.md`, `docs/spec.md` (one sentence), `CHANGELOG.md`
- [ ] 5.2 Keyboard and screen reader checks of the menus; `pnpm check`, `pnpm build`, a11y job pass
