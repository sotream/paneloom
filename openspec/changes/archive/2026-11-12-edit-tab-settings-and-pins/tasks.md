## 1. Pin contract

- [ ] 1.1 `PINNED_PATH` accepts `/props/columns/<field>/polarity`; validator rule (a delta column of the widget, else `invalid_value`); `migrate.ts` reads the first segment; regenerate the JSON schema; `docs/catalog.md`; tests (valid, missing column, non-delta column, duplicate, the limit of 8, a DataTable and a non-table)
- [ ] 1.2 `restorePinned` walks paths generically and restores a column polarity (changed, unchanged, column removed or no longer delta drops the pin); `editWidget` tests that a pinned table polarity survives an AI edit and is listed in `restored` when the model changed it

## 2. Versions API

- [ ] 2.1 Migration `0007_version_change.sql` (`change jsonb NULL`), upgrade fixture `store-0006-v2.sql` and its test; `addVersion` stores `change`
- [ ] 2.2 `PUT /dashboards/:id` and `POST /revert` accept and validate `change` (with `value`); `GET /versions` returns `widgetId`, `change`, the cut `request`, and filters by `?widgetId=` (the widget's changes and its generation version); `openapi.ts`; integration tests

## 3. Design system

- [ ] 3.1 `IconButton` `tooltip` prop (default the `aria-label`); the filled and outline pin icons and `Undo2` exported from the design system; stories and tests (name, pressed, tooltip text, dark and light)
- [ ] 3.2 `SegmentedControl` (radiogroup, arrow keys, Home and End, one tab stop), stories and tests in light and dark

## 4. Frontend

- [ ] 4.1 The Edit tab order (Refine this widget with the button "Refine", History, Settings); `settings.tsx`: Title, Which change is good (`SegmentedControl`), Sort (bar chart `categoryOrder`, table `orderBy` and `props.sort`) by widget type, hidden when absent, the paths and saves of decisions 7 to 12; the Direction control leaves `query-tab.tsx`; tests per widget type, the auto-pin, the pin toggle on an unchanged field, unpin keeps the value, the limit of 8, 409 and failure
- [ ] 4.2 `history.tsx` and `api.ts`: the list for the widget with who and when, the texts of decision 16, Undo as a forward save of this widget from the version before its latest entry (works after another widget changed, disabled for an undo or the creation, a rejected document keeps everything), the canvas "Undo last change" sends the `undo` change; tests
- [ ] 4.3 The "Change" button on the generated direction line (editors only) opens the Edit tab at the matching "Which change is good" field; tests (revises the `low-confidence-reason-and-polarity-line` test that expected no Change on it)
- [ ] 4.4 `messages.ts`, `docs/ui.md`; a browser check of the Edit tab for a KPI card, a bar chart and a table (light and dark)

## 5. Closing

- [ ] 5.1 `CHANGELOG.md`; `pnpm check` and `pnpm build` pass; `test:integration` of the backend passes
