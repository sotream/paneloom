## Why

The root-cause analysis of the billed rerun of 2026-11-22 (Sonnet and Opus 5.5 on the erp and enterprise tiers, read with `--debug-raw`) found four causes that are not the model's reading of the data. The owner approved these fixes on 2026-11-22.

1. **Selection answers with prose.** Sonnet and Opus answered the selection call with a sentence and then the JSON, for example `The view rpt_employee_headcount has department but no overtime hours. ... {"tables": ["hr_employee_snapshot"]}`. `parseModelOutput` reports `prose_around_json`, `parseSelection` turned that into `invalid`, and the flow fell back to the filter without a word, although the answer named the right table.
2. **The selection prompt never asked for JSON only.** The step-2 prompts say "Reply with exactly one JSON value and nothing else: no prose, no markdown, no code fences."; `select@1` did not. The longest prose measured before the JSON was about 150 tokens, within the 256 of the call.
3. **A date value without the format.** A filter value like `"last month"` on a `timestamp` column got "The value does not fit a timestamp column.", and the repair did not learn which format fits.
4. **`ent-shipments-by-carrier` grouped by name.** Grouping by `carrier_name` gives the same counts as `carrier_code` and is as good an answer; `result_values` accepted the codes only.

## What Changes

- `table-selection` is still open (not archived), so fixes 1, 2 and 4 edit its own deltas in place:
  - `table-selection` "The validated selection": one JSON object (or one fenced block) with text around it is used; two objects or none still fall back. Step 2 keeps rejecting prose. New scenario with the recorded answer.
  - `prompt-builder` "The table selection prompt": the prompt is `select@2` (`selectionPromptVersions` `{ select: 2 }`), `select@1` plus the step-2 line against prose; `PromptId` keeps `select@1` for old traces. `maxOutputTokens` stays 256 (150 measured).
  - every other delta of `table-selection` names `select@2` where it named `select@1` (the trace, egress, eval harness).
  - `eval-harness` "Cases for table selection": `ent-shipments-by-carrier` (and so `ent-fallback-timeout`, "same checks") accepts the counts by carrier code or by carrier name (`any_of`), on the base tables and on the view; an `any_of` whose holding alternative has a skipped result check is `skipped`, so the static counts of skipped checks stay.
- `eval-and-parse-fixes` (open too): its `--debug-raw` record names `select@2`.
- `dashboard-validation` (MODIFIED, whole "Schema-aware checks"): the `type_mismatch` message of a `date` or `timestamp` value names ISO 8601 with an example. This is repair feedback, not a prompt: no prompt id or hash changes.
- `docs/model.md` and `docs/catalog.md`: `select@2`, the prose rule of the selection, the `any_of` skip, the date message.

Not changed: the step-2 prompts (`prompt.ts`) and their ids. The open change `prompt-rules-mixed-value-and-entities` says `select@1` is unchanged; it should read `select@2` when it lands.
