## Why

`aw-chat-add-scrap-by-reason` ("Add scrapped quantity by scrap reason.") has 16 scrap reasons. Models build the BarChart with `top: 10` though the request names no count, so 6 of the 16 reasons are folded into Other and the `result_values` check fails. The record: Haiku 0 of 5 on `main` at `99c697a6`; earlier Haiku 1 of 5 and Sonnet 2 of 5 (`docs/eval-runs/real-schema-adventureworks/`); Opus 5 of 5.

The root cause is in the catalog text. The BarChart usage note says what `top` does, "top is how many bars show before the rest is folded into Other.", but not when to set it. A model that reads "top" as a setting to fill in picks a round number. The RCA proposed saying when: only when the request names how many.

## What Changes

- **Catalog text.** In the BarChart `usage` of `packages/catalog/src/catalog.ts`, "top is how many bars show before the rest is folded into Other." becomes "top, set only when the request names how many, is how many bars show before Other." The note goes from 373 to 392 characters, so it stays within the limit of 20 to 400. No other component has a `top` prop. `catalog.v2.json` is rebuilt (`prompt-builder` "The catalog description", MODIFIED).
- **Ids.** The catalog text is in every system message, so all eight version tables get new ids, the next free numbers: `generate` 55 to 62 and chat 53 to 60 (`prompt-builder` "Prompt versions of the top rule", ADDED). Old ids stay in `PromptId` and are never built again. Hashes are recorded again from the new texts.
- **Sizes.** Each system message is 19 characters longer and still within the `prompt-diet` bounds. The tightest are `generate` and `edit` with data checks and a question allowed: 23.26 % shorter than before `prompt-diet`, against a bound of 23 % (34 characters to spare). The tightest chat kind is `chat` scoped, plain, with a question allowed: 20.39 % against 20 % (58 characters to spare).
- **Measurement.** No separate run. The owner decided that this change is measured by the full `eval-case-fairness` baseline (its task 4.1): 118 cases on Haiku, Sonnet and Opus, `--repeat 5`, `--execute`, run after this change lands. Its cost is in that baseline.

## Impact

- Specs: `prompt-builder` (MODIFIED "The catalog description", ADDED "Prompt versions of the top rule").
- Code:
  - `packages/catalog/src/catalog.ts` and `packages/catalog/schema/catalog.v2.json`;
  - `packages/model/src/prompt.ts` (the eight tables) and `packages/model/src/types.ts` (`PromptId`);
  - the tests that pin the catalog text, its length, a prompt id or a hash;
  - `docs/model.md` and `CHANGELOG.md`.
- No case, check, seed or scripted answer changes. No budget change.
- Measurement: this is a prompt change, measured by the `eval-case-fairness` baseline run on `main` after it lands (owner decision). No billed run is part of the implementation.
