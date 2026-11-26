## Why

On Groq, `gpt-oss-20b` and `gpt-oss-120b` answer `count_distinct` of an id marked `"unique": true` where the case expects `count` (5 misses in the latest runs, also in older ones). The data-check line says `with "unique" count rows, not count_distinct.`: "count rows" names no aggregation, and the only worked example (`loan_ref`) shows `count_distinct`. The owner approved the fix.

## What Changes

- **`SIGNAL_RULES`, data-check families only, one phrase** (`model-prompt`, MODIFIED "The shortened system text"): `with "unique" count rows, not count_distinct.` becomes `with "unique" use count, not count_distinct.` (-1 character). The line is in `sharedRules`, so generate, edit and chat change together. `select.ts` has no such line.
- **Ids** (`prompt-builder`, ADDED "Prompt versions of count-unique-wording"): the four data-check tables move to `generate` 87 to 90 and chat 85 to 88; the four others keep theirs. `PromptId` gains 24 ids and keeps every old one.
- **Lengths** (`prompt-builder`, ADDED "Size bounds after count-unique-wording"): the data-check families are 1 character shorter; `generate` with a question allowed 10 469 and 12 171, `chat` 13 497 and 15 229. No bound moves.
- **Measurement**: Groq (free) before and after on the 10-case overfit set; Anthropic (billed) on the 24 cases of `join-depth-and-names`.

## Impact

- Specs: `model-prompt`, `prompt-builder`.
- Code: `packages/model/src/prompt.ts` (one phrase, four version tables, comments), `packages/model/src/types.ts` (`PromptId`); the tests that pin the line, lengths, hashes or ids; `docs/model.md`, `CHANGELOG.md`.
- Unchanged: the example line, `TABLE_RULES`, `JOIN_RULES`, `select.ts`, the catalog text, `promptLimits`, the validator.
- Order: archive after `group-by-identifier` and `join-depth-and-names`. The MODIFIED "The shortened system text" is built on `join-depth-and-names`' version of it.
