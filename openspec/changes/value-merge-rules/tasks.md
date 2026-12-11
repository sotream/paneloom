Approved by the owner and the designer in December 2026 as parts 2 and 3 of five. Each group is one commit on its own branch, squash merged; groups 1 to 3 are one pull request each in this order, group 4 is only if needed.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run in groups 1 to 3 (none is needed). Everything runs on a throwaway local PostgreSQL and MySQL bound to 127.0.0.1.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- `pnpm -r typecheck` before every merge.

## 1. Data, store and compiler

- [ ] 1.1 `packages/data/src/variants.ts`: the tie rule (clean spelling first, then byte order) and `variants.rows`; types; unit tests of the three new scenarios.
- [ ] 1.2 Migration `value_rules` (next number), `dashboard_messages.outcome` allows `propose_merge` and `merged`, `dashboard_versions.reason` allows `merge`; the upgrade fixture of the store before it, its README paragraph and test; every test that lists the applied migrations.
- [ ] 1.3 `Schema.valueRules` and the `CASE` in the PostgreSQL and MySQL compilers (parameters, `= ANY`, `CAST ... AS BINARY`, no join key, no null change), with unit tests and the injection corpus with a rule; the SQL check accepts the `CASE`.
- [ ] 1.4 Backend: the rules store, `GET|PATCH|DELETE /api/v1/sources/:id/value-rules`, the rules put on the schema everywhere a query is compiled (runs, filter options, exports, alerts and reports, cost guard, Show query, Copy for AI), the Activity rows of kind `settings`, the limits, the cascade with the source; the OpenAPI document and `docs/` lines.
- [ ] 1.5 Inactive rules (column missing or not text) and Replace file keeping the rules and dropping the variants cache.
- [ ] 1.6 `pnpm -r typecheck`, `pnpm lint`, unit and integration tests (PostgreSQL, MySQL, CSV), `pnpm storybook` build.

## 2. Findings, picks and the guard (backend)

- [ ] 2.1 The finding after a turn (`propose_merge`, the detail, the denominators, the sets), kept records, new-spelling findings, the Replace-file text.
- [ ] 2.2 `POST /api/v1/dashboards/:id/chat/finding` (merge, keep, add; names; `409 finding_decided`), the version of reason `merge`, the composed answers, the audit rows; the Undo of a merge version (`undoTurn`) deleting its rules.
- [ ] 2.3 Part 3: the grammar, the lookup of values in the text columns with its bounds, the one-card answer, the clarify for several columns, the “couldn’t find” texts.
- [ ] 2.4 The guard of “A reply about merging is composed from what was applied” (code only) and the exclusion of findings and picks from the model's conversation. Check, with a diff of the prompt text of `generate`, `edit` and `chat`, that no prompt changed.
- [ ] 2.5 `pnpm -r typecheck`, `pnpm lint`, unit and integration tests, `pnpm storybook` build.

## 3. Design system and frontend

- [ ] 3.1 `InfoIcon`; `Popover`; `MergedMarker`; `FindingCard` (full, compact, summary, quotes in monospace, note lines, `Edit name` inside the card); stories for each state of frames 1 to 12 in light and dark, and the a11y checks of the design system.
- [ ] 3.2 The marker in `BarChart`, `LineChart` legend, `DataTable` text cells, `FilterOption`, and next to the title in `WidgetShell` for a KPI; the frontend supplies the rules and the merged labels; the caption of 16 Nov is gone.
- [ ] 3.3 `ChatPanel`: the finding cards and the buttons (ghost left, secondary right), the result lines and rows, Review each and Review top 5, 409 handling; `Remove N widgets` moved right; 16 px above the composer divider.
- [ ] 3.4 Choices rows for rules (`Undo`, `Show`, `Change`), rule rows first, the model's lines unchanged below; the source page “Value rules” list, Sample values quoting.
- [ ] 3.5 `pnpm -r typecheck`, `pnpm lint`, unit tests, `pnpm storybook` build, and the tester's browser suites with `A11Y_BROWSER`.

## 4. A prompt change, only if the designer or the owner asks for it later

- [ ] 4.1 Needs owner OK + full eval run. Nothing in groups 1 to 3 needs it. If an assumption of the model about spellings must be hidden reliably (design, answer 2), the prompt would have to make the model write the column of an assumption; that is a prompt text change, a full Haiku and Sonnet run (about 6 USD) and the owner's OK first. Not planned.

## 5. Tester (black-box, from the specs only)

- [ ] 5.1 From `specs/` of this change only, without reading the implementation diff: a test for each scenario of `value-rules`, `value-merge-chat`, `merged-value-marker`, the compiler's `CASE` (PostgreSQL, MySQL and CSV), and every MODIFIED requirement. A found bug is an `it.fails("BUG: ...")` test.
- [ ] 5.2 Run the black-box suite, including the browser suites with `A11Y_BROWSER`, on throwaway servers; free runs only.

## 6. After merge

- [ ] 6.1 Remove the worktree and the branch once the pull requests are merged.
