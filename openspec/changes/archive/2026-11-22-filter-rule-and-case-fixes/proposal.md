## Why

The root-cause analysis of the Sonnet and Opus full runs of 2026-11-22 (`claude-sonnet-5-5` and `claude-opus-5-5`, 106 cases, `--debug-raw`), approved by the owner on 2026-11-22, found one prompt cause and four harness or case causes of misses:

1. **The filter-only line is read too broadly.** Since `prompt-rules-mixed-value-and-entities` the line "When the request is only for a filter on a column with more than 50 distinct values, reply with one clarification ..." sits after the two "Also ask" lines. On "Show the number of leads and a filter for the lead name." (`crm-filter-by-lead-name`) Sonnet asked 5 of 5 times instead of building the KpiCard with no Filter and a "more than 50 values" assumption, which the Filter rule of the shared rules asks for.
2. **A false positive of `assumptions_present`.** The data-number test (`\d{3,}`) matched "100" in "Values are read as percentages from 0 to 100" (`infra-direction-peak-cpu`, Opus 4 of 5). A scale bound is a definition, not data.
3. **`hd-the-urgent-ones` accepts only a question.** "Show me the urgent ones." can be read as priority High or P1, and a dashboard that filters on `priority` and says so in an assumption is not a silent guess.
4. **`crm-direction-average-deal` demands `neutral`.** A larger average deal is a sensible reading of better; the case rejected `higher_is_better`. Neutrality when unclear is already measured by `infra-direction-host-count` and `crm-direction-source-table`.
5. **A load flake.** `scripts/check-image.sh labels > with no EXPECT_* ...` in `packages/backend/test/scripts.test.ts` timed out at the 5 s default under the parallel full run (it passes alone 3 of 3). This is a test fix with no spec.

## What Changes

- **Prompt (new ids where a question is allowed).** The filter-only line of `generate`, `repair`, `edit`, `edit-repair` and its chat twin ask only when the request asks for nothing but such a filter (no measure and no other widget), and say that a request that also asks for a measure or a widget is built, with no Filter and a "more than 50 values" assumption. The line stays in its place. `clarifyPromptVersions` … `clarifySignalJoinPromptVersions` go from 19 to 22 (chat 17 to 20) to 23 to 26 (chat 21 to 24); the four no-question tables are unchanged.
- **Budget.** The line is 202 characters longer, which the three `shop` chat cases (about 160 characters under the chat budget) cannot absorb, and which drops the relations from the largest step-2 repair of `erp-spend-by-supplier-country`. `budgetChars` and `chatBudgetChars` go from 24 000 to 24 500.
- **Harness.** `assumptions_present` removes the bounds of a percentage scale (`0 to 100`, `0-100`, `100 %`) before its data-number test.
- **Cases.** `hd-the-urgent-ones` accepts a question or a dashboard filtered on `priority` whose assumption says what urgent means; `crm-direction-average-deal` checks `polarity_not_inverted` `higher_is_better`. One new case, `hd-filter-by-ticket-number`, guards the filter rule on the helpdesk seed (106 cases, 93 simple).
- **Test.** The script tests of `packages/backend/test/scripts.test.ts` get a 20 s timeout.

## Impact

- Specs: `model-prompt` (MODIFIED "The prompt says when not to build a Filter"), `prompt-builder` (ADDED "Prompt versions of the filter-only rule", MODIFIED "Limits and input checks"), `eval-checks` (ADDED "A scale bound is not a number from the data"), `eval-harness` (ADDED "A cross-domain guard for the filter rule", "Two cases accept what the prompt allows").
- Code: `packages/model/src/prompt.ts`, `packages/model/src/types.ts`, `packages/evals/src/checks.ts`, `packages/evals/src/cases.ts`, two case files, one new case and scripted answer; tests that pin prompt ids, case counts and the budget; `docs/model.md`.
- Measurement: a prompt change. The pull request is not merged until the owner accepts a targeted billed eval (`eval-measurement` "Rule for changing the generate prompt"); no billed run is part of the implementation.
