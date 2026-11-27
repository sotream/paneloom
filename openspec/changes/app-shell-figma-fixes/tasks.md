## 1. Implementation

- [x] 1.1 `SourceCard`: metallic rim on the whole card following the pointer angle (shared with `DashboardCard`); no tilt, no scale; touch and reduced motion: border and shadow only.
- [x] 1.2 `EmptyState`: optional `mark` prop in the icon slot, no tile, 16 px gap to the heading; `icon` and `mark` not together.
- [x] 1.3 `Sources.tsx`: pass the animated P as `mark`; remove the sibling above `EmptyState` and the interim comment.
- [x] 1.4 Copy "Connect a database or upload a CSV file. Paneloom only reads it: nothing is changed in your database." in `Sources.tsx` and the no-source admin state of `Dashboards.tsx` (one constant).
- [x] 1.5 Stories: `SourceCard` hover with rim; `EmptyState` with `mark` (light and dark); `Sources` first run.
- [x] 1.6 Update `docs/ui.md` (~line 78 Sources first run and card hover; Dashboards empty state line) and `CHANGELOG.md`.

## 2. Tests (separate tester, from the spec only)

- [ ] 2.1 Source card hover: rim present, angle follows the pointer, no `transform`, no `--pl-tilt-*`; touch and reduced motion: no rim.
- [ ] 2.2 Empty Sources (admin): `#paneloom-p` inside `EmptyState`, no tile, 16 px to the heading, exactly one `#paneloom-p`, same node after re-render.
- [ ] 2.3 Empty Sources and Dashboards (admin, no source): the new line; button order Connect database, Upload CSV file.
- [ ] 2.4 Non-admin Sources: `database` tile, no logo (unchanged).
