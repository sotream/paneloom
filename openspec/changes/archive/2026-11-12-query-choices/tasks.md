## 1. The rows

- [ ] 1.1 `choiceRows(widget)` in `@paneloom/catalog/reading` (assumptions, direction lines by pin, Title and Sort rows for pinned fields); the sort and direction wording moves there from the frontend's `settings-model.ts` (the frontend imports it); tests: a KPI card (AI direction, pinned direction, pinned title), a table with two delta columns pinned separately, a bar chart sort, a pinned direction is not repeated, a path Settings cannot set has no row, the legacy sentence stays hidden

## 2. Backend

- [ ] 2.1 Migration `0008_version_actor.sql`, upgrade fixture generation `store-0007-v2.sql` and its test; `insertDashboard` and `addVersion` store the request's actor; tests that every reason records it
- [ ] 2.2 `GET /dashboards/:id/widgets/:widgetId/choices` (decision 6), `openapi.ts`, `docs/api.md`; integration tests: pinned by me, by another actor, no actor, a pin that was removed and added again, a widget with no pins, the 200-version limit, no id in the response
- [ ] 2.3 Copy for AI: "Choices:" with "(AI)" / "(set by a person)"; tests, including that no label appears

## 3. Design system

- [ ] 3.1 `ChoiceSource` with stories, tests (text, icon only for `you`, custom label, truncation, contrast in both themes) and `docs/design-system.md`

## 4. Frontend

- [ ] 4.1 The Query tab: "Choices", the subtitle, the rows with `ChoiceSource` before "Change", "Change" on every row for editors opening the matching field; the choices request; viewer text; `api.ts`, `messages.ts`, `docs/ui.md`; tests (editor and viewer, who=you with and without a known actor, the fallback, the row order, each "Change")

## 5. Closing

- [ ] 5.1 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; `test:integration` of the backend passes; the work may be split into reviewable pull requests (rows and backend, design system, frontend)
