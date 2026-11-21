The implementation starts only after the owner approves this change. Frontend only; no API or backend task.

## 1. Header (frontend)

- [ ] 1.1 `screens/dashboard-header.tsx`: the `IconButton` with `PencilIcon`, `aria-label` and tooltip "Rename dashboard", always visible, at the right of the title before the ⋯ button; shown only when `editor` is true (role and `level`), and on a draft by the role alone
- [ ] 1.2 The pencil and the Rename menu item both call the same `setRenaming(true)`; the pencil is hidden while the field is open; focus returns to the title when the field closes
- [ ] 1.3 `RenameField`: blur saves (as Enter does) unless the value is empty or unchanged, Escape cancels and restores the title, all text selected on open; guard against a double save (Enter then blur)
- [ ] 1.3b The card's Rename on the Dashboards page: the same field behaviour (blur saves, Escape cancels, empty or unchanged saves nothing, no double save); share `RenameField` where the two screens allow
- [ ] 1.4 The title one line with an ellipsis and the pencil and ⋯ buttons never cut at narrow widths (`min-width: 0` on the title, `flex-shrink: 0` on the buttons)
- [ ] 1.5 On a draft the pencil focuses the draft's title field and selects its text; nothing is sent
- [ ] 1.6 `pnpm check`; `CHANGELOG.md`

## 2. Unit tests

- [ ] 2.1 Pencil: present for editor and admin, absent for viewer and for a `view` level, accessible name and tooltip, always visible (not tied to hover)
- [ ] 2.2 Field: all text selected; Enter saves; blur saves; Escape cancels; empty and unchanged values save nothing; one `PUT` per rename; Rename in the menu opens the same field
- [ ] 2.2b Card: Enter saves, blur saves, Escape cancels, empty and unchanged send no `PUT`
- [ ] 2.3 Narrow width: title truncates, both buttons remain
- [ ] 2.4 Draft: pencil focuses and selects the title field, no request

## 3. Tests (tester)

- [ ] 3.1 Black-box tests from this change's scenarios (roles and levels, keyboard and pointer routes, save on blur, narrow viewport, the draft), written from the specs only
