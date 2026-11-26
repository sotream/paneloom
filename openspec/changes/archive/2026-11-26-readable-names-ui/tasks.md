The owner approved this change on 2026-11-25 (design, "Decided by the owner"). It ships alone: no prompt, no eval. Order, each part one commit on its own branch, squash merged: the implementer (1, 2), the tester (3), the closing (4).

Rules for every part: no AI attribution in a commit or pull request; no real credential, test values only, never read `.env` files; prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`; bind any service to 127.0.0.1, stop it, and check `ps` for an orphan `cli.js serve` under the worktree before reporting.

## 1. The rule and Query details (implementer, catalog)

- [x] 1.1 `packages/catalog/src/describe-query.ts`: `humanField` becomes the rule of `readable-names` "One rule turns a key into a readable name" (steps 1 to 5, the six acronyms); add `inSentence`; export both from `index.ts` (`humanField` is exported already).
- [x] 1.2 The parts of `queryDetails` take a naming (key form, as today, or readable form) so that `readableQueryDetails` and `queryDetails` are built from the same parts; `queryDetails` and `describeQuery` output stays byte for byte (their tests pass unchanged).
- [x] 1.3 `packages/catalog/src/reading.ts`: `aliasName` calls `humanField`; add `readableQueryDetails(widget)` with the wording of `query-details` "Readable query details" (sort by `sortLabel`).
- [x] 1.4 `emptyTitle`: conditions name their fields with `inSentence(humanField(...))`, a joined field `<field> (<join>)`.
- [x] 1.5 Tests next to the code: the rule's table of keys from the spec, `inSentence`, the readable details, the empty title.

## 2. Screens (implementer, frontend)

- [x] 2.1 `packages/frontend/src/source-name.ts`: `nameFromFile` drops the extension and calls `humanField`; `source-name.test.ts` gains `OrderLines.csv` and `api_logs.csv`.
- [x] 2.2 `canvas/query-tab.tsx` and `canvas/period.ts`: the Query details rows and the Period from `readableQueryDetails`; the Source row falls back to `humanField(<key>)`. `canvas/inspector.tsx` meta line uses the same period text.
- [x] 2.3 `canvas/line-model.ts`: series `name` is `aliasName(widget, alias)`; `chartColumnLabel` gives "Week of" for a week, else `aliasName`. `canvas/data-widgets.ts` passes the widget.
- [x] 2.4 Non-tester tests that pin a key on screen, smallest change, each listed in the pull request body (start with `query-tab.test.tsx`, `line-model.test.ts`, `empty-text.test.ts`, `widget-shell.test.tsx`, and `grep -rn "as row_count\|count of rows as\|by month of" packages/frontend/test packages/backend/test`). `copy.test.ts` and `describe-query*.test.ts` must pass unchanged.
- [x] 2.5 `docs/catalog.md` (or where `describeQuery` is documented): one paragraph on the readable form and the rule; a `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 2.6 `pnpm check` and `pnpm build`; the frontend browser suites with `A11Y_BROWSER` set (they skip silently without it).

## 3. Tester (black-box, from the specs only)

- [x] 3.1 From `specs/` of this change only, without reading the implementation diff: a test for each ADDED and MODIFIED scenario: the rule's keys, names and edge cases; `inSentence`; Query details in the Query tab (Count of rows, Month of Date, measures, sort, conditions, joins, period); the inspector meta line; the chart series and table headers; the empty title; Upload CSV Name and hint; stored names shown as written; the Source row fallback; Copy for AI and Copy SQL unchanged; a hidden column absent. (Ticked at archive: tester #679.)
- [x] 3.2 Bring the tester files that pin a key-form text on screen to the new values (grep the tester files for `as row_count`, `count of rows as`, `by month of`, chart headers by alias); a bug found is committed as `it.fails("BUG: ...")`. (Ticked at archive: tester #679.)

## 4. Closing

- [x] 4.1 The designer looks at the built app (Query details, charts, empty title, Upload CSV); a change she asks for is a delta. (Ticked at archive: left to the designer's look at the built app (standing rule); a change she asks for is a later delta.)
- [x] 4.2 Archive the change (`openspec archive readable-names-ui`) when every box is ticked; then remove the worktree and the branch of each merged pull request. (Ticked at archive: archived in the chore(openspec) archive pull request.)
