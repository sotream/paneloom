Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Do not touch `describeQuery`, `queryDetails` or "Copy for AI" output.
- Keep to note geometry and naming. Do not change how widget content is clipped or fitted (that is #1189); if both changes edit `.data-notes` or `bars.ts`, rebase on whichever merged first.

## 1. Note block (design system)

- [x] 1.1 `packages/design-system/src/table.ts` or `data-note`'s module (where `NOTE_HEIGHT` 28 lives; reuse it): export `NOTE_STEP = 20` and `noteStackHeight(count: number): number`: `0` when `count` is not a finite integer or is below 1, else `NOTE_HEIGHT + NOTE_STEP * (count - 1)`. Export both from `packages/design-system/src/index.ts`.
- [x] 1.2 `packages/design-system/src/bars.ts`: `visibleBarCount(bodyHeight, total, notes = 1)`: the room is `8 + noteStackHeight(notes)`; `BAR_NOTE_HEIGHT` stays 36. Values: `(252,12,2)` 7, `(250,12,2)` 6, `(252,12,3)` 6, `(162,6,2)` 3; the one-note results are unchanged.
- [x] 1.3 `packages/frontend/src/canvas/canvas.css` line 95 and `packages/frontend/src/canvas/index.tsx` line 584 (`.data-notes`): make the block 28 + 20 × (n − 1) px high with the first text at 6–22 px and each next text 4 px under the previous one (for example: `gap: 0`, the first note 28 px, each next note a 20 px box with its text at the bottom, the box overlapping the previous note's 6 px bottom padding with a −6 px top margin; or `gap: var(--space-1)` between 16 px-high lines with a 6 px padding above and below the stack — the implementer picks, the positions are the contract). Keep the `padding: var(--space-2) 0` outside the block. No divider, no border. A single note renders as today (28 px). Pass the number of notes to `visibleBarCount` where `BarChart` is sized from the body height; check the LineChart body height uses the same block height for its notes.
- [x] 1.4 Check in the browser at 1400 px with the "Revenue and paying accounts" widgets (LineChart "MRR by month, $" with the partial-bucket and missing-values notes): the two texts are 4 px apart, the block is 48 px, nothing overlaps the axis labels or the widget padding.

## 2. Names (catalog and frontend)

- [x] 2.1 `packages/catalog/src/describe-query.ts`, next to `humanField` (line 225): add and export `humanColumn(key: string): string`. Split the key as `humanField` does (reuse its steps; do not duplicate the camel case regex: extract the split into a small helper both call). When the result has at least two words and the last word lower-cased is in `{ usd: "$", eur: "€", gbp: "£", uah: "UAH" }`, return `humanField` of the key without that word, then `, ` and the sign. Otherwise return `humanField(key)`. Leave `humanField` and `ACRONYMS` as they are. Export from `packages/catalog/src/index.ts` (line 27).
- [x] 2.2 Use `humanColumn` instead of `humanField` where a column is named: `describe-query.ts` lines 69, 79 (the field, not `d.bucket`), 244 (`sentenceField`, the column only, not the table key), `reading.ts` line 57 (`aliasName` fallback), `packages/model/src/suggestions.ts` lines 13, 51, 52 (column names only; line 17 names a table). Keep `humanField` for tables, joins, buckets and `nameFromFile` (`packages/frontend/src/source-name.ts`), and `query-tab.tsx` line 84.
- [x] 2.3 `packages/frontend/src/canvas/data-notes.ts`, `missingNotes`: for a `KpiCard` the label is `humanColumn(m.field)` (do not call `labelOfField`); for other widgets `labelOfField(widget, m.field) ?? humanColumn(m.field)`. Update the doc comments of `missingNotes` and `missingNote` (`messages.ts` line 298).
- [x] 2.4 UI text changes here (the missing-values note, Query details, chart series names): run the Storybook layout check for `KpiCard`, `DataNote` and the Query tab stories that show these texts (a "MRR, $" name is shorter than "MRR usd"; check nothing wraps or cuts), and for a `BarChart` story with two notes.
- [x] 2.5 `grep -rn "MRR usd\|Mrr usd" packages/*/test packages/*/src` and update every pin; the texts listed in the specs of this change are the new values.

## 3. Checks

- [x] 3.1 `pnpm -r typecheck`
- [x] 3.2 `pnpm lint`
- [x] 3.3 `pnpm --filter @paneloom/design-system test`, `pnpm --filter @paneloom/catalog test`, `pnpm --filter @paneloom/frontend test`, `pnpm --filter @paneloom/model test`

## Black-box tester tasks

Write from the specs only; do not read the implementation. Existing tester files that pin "MRR usd" (`packages/catalog/test/tester-readable-data-notes.test.ts`, `packages/backend/test/tester-readable-data-notes-ui.integration.test.ts`) change to the new values of this change.

- [x] T.1 `humanColumn`: the three scenarios of `readable-names` "A currency suffix in a column name is the format" (the suffix list, camel case and separators, the not-a-suffix keys), plus `humanField("mrr_usd")` still "MRR usd" and `nameFromFile("sales_usd.csv")` still "Sales usd".
- [x] T.2 Missing-values note: the KPI scenarios of `data-notes` ("Leads" sum of `amount` gives "9 of 3,436 rows have no Amount"; "Monthly revenue" on `mrr_usd` gives "9 of 3,436 rows have no MRR, $"); the `DataTable` label, the `BarChart` and the `LineChart` (`mrr_usd`, "MRR, $") scenarios. Browser: the same texts on a dashboard over a CSV with `mrr_usd` and 9 empty cells.
- [x] T.3 Query details: a `KpiCard` titled "MRR, $" reads "Sum of MRR, $"; a `LineChart` on `mrr_usd` reads "Sum of MRR, $"; a KPI titled "Leads" over `amount` still reads "Sum of Leads"; `queryDetails` and `describeQuery` output is unchanged.
- [x] T.4 `noteStackHeight` for 0, 1, 2, 3, -1, 1.5, NaN (0, 28, 48, 68, 0, 0, 0) and `visibleBarCount` with 1, 2 and 3 notes (the `bar-chart` scenarios).
- [x] T.5 Browser, with `A11Y_BROWSER` set (these suites skip silently otherwise): a LineChart with the partial-bucket and missing-values notes has two texts 4 px apart and a 48 px block (measure the two text boxes); a single note is 28 px; no element between the notes; a BarChart with two notes shows fewer rows than with one when the body is tight, and no row reaches into the notes.
