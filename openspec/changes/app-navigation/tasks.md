## 1. Routes and shell

- [ ] 1.1 `router.ts`: new routes, redirects from the old hashes, tests for every old and new shape
- [ ] 1.2 Top bar: links, New dashboard, theme toggle, account menu; narrow layout
- [ ] 1.3 Theme toggle with `localStorage` (guarded) and `data-theme`

## 2. Screens

- [ ] 2.1 Settings with tabs (General, Data & privacy, Access tokens); the hash carries the tab
- [ ] 2.2 `layout` in the dashboards list (backend, OpenAPI, test) and the thumbnail component with a story
- [ ] 2.3 Dashboards page as cards; empty state
- [ ] 2.4 Dashboard page header with the ⋯ menu

## 3. Widget header

- [ ] 3.1 `WidgetShell`: view icons, divider, inspector icons; story; the layout check still passes

## 4. Docs and closing

- [ ] 4.1 `docs/ui.md`, `docs/api.md`, `docs/design-system.md`, `docs/spec.md` (one sentence), `CHANGELOG.md`
- [ ] 4.2 Keyboard and screen reader checks of the menus; `pnpm check`, `pnpm build`, a11y job pass
