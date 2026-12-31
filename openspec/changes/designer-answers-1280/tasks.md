Groups 1 to 6 touch different files and can run in parallel. Group 5 needs `replacedAt` of group 1 in the source view (optional field: it can start before). Unit tests of a group go with it.

## 1. Stored time of a replacement (backend)

- [ ] 1.1 `packages/backend/migrations/0035_source_replaced_at.sql`; fixture `test/fixtures/upgrade/store-0034-v2.sql` with its README paragraph, `test/upgrade-0034.integration.test.ts`, and the tests that list migration versions.
- [ ] 1.2 `src/api/csv-replace.ts` (the `UPDATE` in the swap), `src/api/context.ts` (`SourceRow`), `src/api/store.ts` (`sourceView`), `src/api/openapi.ts`; `docs/api.md`. Tests in `source-replace.integration.test.ts`.

## 2. Unusual rows (backend)

- [ ] 2.1 `src/api/unusual.ts`, `run-extras.ts`, `execute-widget.ts`: a KPI with no date is checked on the first date column another widget reads. Tests in `unusual.test.ts`, `unusual.integration.test.ts`.
- [ ] 2.2 `src/api/chat.ts`: the row finding before the spelling finding. Tests: both exist, the next turn, a pending merge request still answered with spellings.

## 3. Components (design system)

- [ ] 3.1 `packages/design-system/src/styles/form.css`: Switch thumb and disabled colours.
- [ ] 3.2 `FileDrop.tsx`, `FormField.tsx`, `styles/form.css`, `packages/frontend/src/ui/index.tsx` (`FileInput`): error and drag-over inside the zone. Check Upload CSV and Replace file.
- [ ] 3.3 `styles/chat.css`: one focus ring in the message field, the landing state included.
- [ ] 3.4 `IdeasMenu.tsx`, `styles/combobox.css`: 13/20 and 378 px.
- [ ] 3.5 `FindingCard.tsx`, `styles/finding.css`: mono chips with a border in every variant.
- [ ] 3.6 `WidgetShell.tsx`, `styles/widget-shell.css`: the centred error, at 2 and 4 rows.
- [ ] 3.7 Stories and `docs/design-system.md` for 3.1 to 3.6.

## 4. Dashboard card

- [ ] 4.1 `packages/design-system/src/DashboardCard.tsx`, `MiddleText.tsx`, `Tooltip.tsx` (only if Esc needs it), `styles/cards.css`; `packages/frontend/src/screens/Dashboards.tsx` (no `title` on the time). Tests: description, cut and whole names, tab stops, Esc, clicks still open the dashboard.

## 5. Source page

- [ ] 5.1 New `packages/frontend/src/screens/source-actions.tsx` with the menu and its dialogs out of `Sources.tsx`; no change on the Sources page.
- [ ] 5.2 `SourceOverview.tsx`: the menu, rename in the title, the result of Replace file, reading again after a change, `#/sources` after Delete source. Tests for admin, editor, viewer, token mode, CSV and database.
- [ ] 5.3 `types.ts`, `Sources.tsx`, `SourceOverview.tsx`: "Updated <time>" from `replacedAt`.
- [ ] 5.4 `ui/ui.css`, `value-rules-list.tsx`, `row-rules-list.tsx`: pinned actions, opaque with the left line, columns keep their widths. Check 700 and 400 px in both themes.
- [ ] 5.5 `merge-values-dialog.tsx`, `ui/ui.css`: "No values match “…”." and "<n> selected" above the buttons.

## 6. Chat, canvas and Alerts screens

- [ ] 6.1 `packages/frontend/src/chat/panel.tsx`: the lamp stays while the AI waits.
- [ ] 6.2 `chat/row-finding.tsx`, `packages/design-system/src/styles/dialog.css`: Keep and Exclude as one group in the footer.
- [ ] 6.3 `canvas/widgets.tsx`: every unusual-rows note goes to the KPI's own line.
- [ ] 6.4 `canvas/canvas.css`: Choices without a border.
- [ ] 6.5 `screens/Alerts.tsx`: icons of the report menu.

## 7. Check

- [ ] 7.1 `docs/ui.md`.
- [ ] 7.2 `pnpm -r typecheck`, then the `verify` skill.
- [ ] 7.3 Compare with Figma 377:4092, 378:4083, 378:4064, 139:32 and 1106:20527 in the running app.
- [ ] 7.4 Tester suites with a browser for cards, start screen, chat, Replace file, leave-out rows, value merge, alerts and the upgrade; update the ones that assert the old behaviour.
