## 1. Low confidence carries a reason

- [ ] 1.1 `LOW_CONFIDENCE` in `@paneloom/catalog` (exported); the frontend uses it and does not mark a `Filter` as low confidence; test the boundary (0.59 low, 0.6 not low) and the Filter
- [ ] 1.2 Issue code `missing_assumptions`; option `requireReason` on `validateDashboard` and `validateWidget` (default off); `docs/catalog.md`; tests: low confidence and no or empty assumptions is invalid with the one code and the message, 0.6 is valid, a Filter is exempt, assumptions present is valid, the default (option off) leaves a stored-style widget valid
- [ ] 1.3 `generate` and its repair pass the option; `edit` and `edit-repair` pass it for the replacement widget only; tests: a generated widget at 0.4 without assumptions goes to repair, an edit of one widget leaves an untouched old low-confidence widget valid; `store.ts` and `access.ts` do not pass it (test: a stored document of that shape still loads)

## 2. The direction line

- [ ] 2.1 `directionLines(widget)` in `@paneloom/catalog` with the three texts as constants; tests for KpiCard (three values and unset), DataTable (one line per delta column with its label, none for other columns), other components, the hidden legacy sentence
- [ ] 2.2 Query tab: model assumptions, then the generated lines; no "Change" on a generated line; the Direction control keeps its select and no longer repeats the text; test that a manual change shows the new line at once, and that a viewer sees the line and no control
- [ ] 2.3 Copy for AI: the same lines in "Assumptions:", the section shown when only generated lines exist; test against the helper strings
- [ ] 2.4 Tests that pin existing behaviour: the "Filters" row and the "What it shows" lines hold only the widget's own query filters (a dashboard-level filter is not in them); a delta with no previous value is labelled "No comparison", not "Neutral" (KpiCard and DataTable)

## 3. Prompt

- [ ] 3.1 `prompt.ts`: drop the direction from the assumptions rule and the direction-assumption sentence from the polarity rule, say the direction is shown from `polarity`; `promptVersions` up by one; `prompt.test.ts` (the old phrases are gone from all four prompts, the rule and example remain, shared system text, versions)
- [ ] 3.2 The three scripted answers lose the old sentence; version strings in model, evals and backend tests, `docs/model.md` (version list), `CHANGELOG.md`

## 4. Measurement (needs the owner's separate yes for the billed run)

- [ ] 4.1 `paneloom-eval run` before and after, `--repeat 5`, `compare --min-repeat 5 --require-gain --current`, at most one re-run; the run record in `docs/eval-runs/`; the cost in the pull request (cap 4 USD)

## 5. Closing

- [ ] 5.1 `pnpm check` and `pnpm build` pass; a browser check of the Query tab (editor and viewer); the `Eval:` line of the pull request ticked
