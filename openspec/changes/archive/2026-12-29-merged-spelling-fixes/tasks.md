# Tasks

Paths are under `packages/`. Start after `keep-finding-open` is merged; rebase on `rename-refuses-existing-value` and `merge-values-on-rules-page` if they landed.

## 1. Store and API

- [x] 1.1 Add `backend/migrations/<next>_value_rule_renamer.sql` (`renamed_by_id`, `renamed_by_kind`, `renamed_by_label`, nullable) and the upgrade fixture, as for `0028_value_rules.sql`.
- [x] 1.2 `backend/src/api/value-rules.ts`: add the columns to `RuleRecord` and every `SELECT` list; `addRecords` sets them when `name` is not in `values`; `PATCH` sets them (or clears when the new name is in `values`).
- [x] 1.3 `backend/src/api/findings.ts`: the same columns in the `add` path's `SELECT` and in `undoMerge`'s restore `INSERT`.
- [x] 1.4 `value-rules.ts` views: return `renamed`, `renamedBy` and `dashboards` (computed before spellings of a hidden column are removed; reuse the dashboard-count function if a sibling change added it). Update the summary in `api/openapi.ts` and `ValueRuleView` in `frontend/src/types.ts`.
- [x] 1.5 `findings.ts`: set `bulk: true` on the groups of a pick with two or more groups (merge and keep).
- [x] 1.6 Integration tests in `backend/test/value-rules.integration.test.ts`: renamer, renamed back, Undo restore, `dashboards` (joined column, hidden dashboard), `bulk`.

## 2. Popover

- [x] 2.1 `design-system/src/MergedMarker.tsx`: take `title?` (default "Merged from n spellings", also the button name) and `byline`; take an optional `listHref` and show ". Full list in Value rules" after the byline, "Value rules" a link, only when there are more than 5 and `listHref` is set; the popover stays open while the link has focus or pointer. Update its test and story.
- [x] 2.2 `frontend/src/value-rules.ts`: `markerOf(rule, me)` builds title and byline ("Merged by"/"Renamed by", `mine`, "… manually"); pass `me` from `canvas/index.tsx`, `canvas/widgets.tsx`, `canvas/filter-bar.tsx` and `mergedLookup`; pass `listHref` (the `#/sources/<id>?table=&column=` address of `router.ts`).

## 3. Choices

- [x] 3.1 `value-rules.ts` `ruleLine`: two or more rules with renamed ones read "“<column>”: <g> groups merged, <r> renamed".
- [x] 3.2 `canvas/query-tab.tsx` and its CSS: buttons on a second row; editor `Change` (with `&edit=1` only for one rule) and `Undo`; viewer `Show`.

## 4. Value rules list and dialog

- [x] 4.1 New small dialog component in `frontend/src` over `ConfirmDelete` with the texts of "What the removal dialog says"; use it for `Remove rule` and for Choices `Undo`; send `DELETE` only on confirm, show the error in the dialog.
- [x] 4.2 `screens/value-rules-list.tsx`: one page table per column (widths with `pageColumnWidths`, as `screens/Access.tsx`), name field in the Name cell, `Edit name` and a ⋯ `Menu` (`Remove rule`, `danger`; inactive rule: menu only) in the actions cell, all spellings joined with " · ", inactive mark in the Spellings cell.
- [x] 4.3 Tests in `frontend/test/value-rules.test.tsx`: Choices buttons by role, dialog texts and Cancel, table content; no horizontal cut at 360 px (check in the browser).

## 5. Chat

- [x] 5.1 `design-system`: add `MergeIcon` (`icons.tsx`) and a `ValueRule` entry in `ChatTypeIcon` (`Chat.tsx`).
- [x] 5.2 `frontend/src/chat/panel.tsx`: a `merged` answer's row is split at the last " — " into `title` and `action`, with `type: "ValueRule"`.
- [x] 5.3 `chat/findings.ts`: `decidedLines` and the full-card branch skip groups with `bulk`; add `bulk` to `FindingGroupView`. Test: Merge all leaves only the question; Review each keeps lines.

## 6. Check

- [x] 6.1 Run the `verify` skill, including `pnpm -r typecheck` and the value-merge UI suites with `A11Y_BROWSER`.
