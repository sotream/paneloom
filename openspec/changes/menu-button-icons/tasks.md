## 1. Design system

- [ ] 1.1 `MenuItem`: `leadingIcon` (before the label, `icon-muted`, `status-error` in the danger tone); `icon` unchanged
- [ ] 1.2 `Button`: `trailingIcon` (after the label, same colour as the leading icon in every variant and state)
- [ ] 1.3 `SourceCard`: `SOURCE_TYPES.mysql`; the tests that add and delete the entry by hand use the real one

## 2. Stories and tests

- [ ] 2.1 Storybook: Menu with icons (CSV file, PostgreSQL, MySQL or MariaDB), Button "Add source" with plus and chevron-down (both themes)
- [ ] 2.2 Tests: `menu.test.tsx` (leading icon, colour, tone, off by default, existing items unchanged), `button` tests (trailing icon in each variant and state, off by default), `shell-components.test.tsx` (`mysql` tile and label)

## 3. Docs and closing

- [ ] 3.1 `docs/design-system.md`, `CHANGELOG.md`
- [ ] 3.2 `pnpm check`
