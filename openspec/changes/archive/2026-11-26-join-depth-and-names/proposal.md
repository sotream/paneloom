## Why

Three measured misses trace to the prompt:

1. **Join depth.** `JOIN_RULES` says "at most 4" joins, but the validator allows a joined table at most `MAX_JOIN_DEPTH` (3) steps from the base (`packages/catalog/src/schema.ts`). On `aw-units-by-category-too-deep` ("Units sold by product category.", four hops) Haiku and Sonnet first built the four-hop join, got `join_limit` and repaired (median 2 attempts on the `eval-case-fairness` baseline). Opus asked. The case still accepts `failed` under a lint allowlist entry, because the prompt never stated the limit (`eval-case-fairness` design 7, task 5.2, moved here).
2. **The name through a self-join.** After `group-by-identifier`, Sonnet answered `shop-headcount-per-manager` 4 of 5. The failed run is a `BarChart` of `count` by `employees.manager_id`, with no join, and says "Managers are shown by their id, not their name." The second join line says "group by a column of the "one" side", which gives no hint that the "one" side has to be joined when it is the base table itself.
3. **One selection answer.** On `aw-avg-list-price-by-product-line`, Haiku answered `select@2` with `{"tables": ["product", "productline"]}`, then "Wait, correction: "productline" is not a table…", then a second JSON value. The parser returns `multiple_json`, the selection falls back, and `selection_chosen_includes` fails. This happened once in the first baseline attempt and once in the committed baseline (`eval-case-fairness`, Haiku 4/5).

## What Changes

- **`JOIN_RULES`, relation families only, three lines rewritten** (`model-prompt`, ADDED "The join lines state the depth limit and the name through a join"; MODIFIED "The shortened system text"):
  - chain line: `(a chain) to a table that the base or a joined table holds a key to, by the relations;` becomes `(a chain of at most 3 joins from the base) to a table it holds a key to;` (-14);
  - base line: `group by a column of the "one" side.` becomes `group by a column of the "one" side, joined even when it is the base table (members per referrer).` (+62);
  - `via` line: `"as" (lowercase letters, digits and "_", starting with a letter) is needed` becomes `"as" (an alias) is needed` (-49). The query line already defines an alias with these words, and `joinSchema.as` uses the same `ALIAS` pattern.

  The net is -1 character. The size bounds of `group-by-identifier` hold (78 % and 81 %), and no bound moves. The tightest message, `generate` relations with a question allowed, has 2 characters to spare (10 854 of 10 856).
- **`select@3`**: after the output-contract line, one new line: `Check every name against the catalog before you answer, and answer once: never a second, corrected JSON value after the first.` (126 characters; `prompt-builder`, MODIFIED "The table selection prompt"). The parser stays as it is (design 4).
- **Ids** (`prompt-builder`, ADDED "Prompt versions of join depth and names"): only the four relation tables move, `generate` 79 to 82 and chat 77 to 80; the four others keep 71, 73, 75, 77 (chat 69, 71, 73, 75). `selectionPromptVersions` becomes `{ select: 3 }`. `PromptId` gains 25 ids and keeps every old one.
- **Cases** (`eval-harness`): `aw-units-by-category-too-deep` stops accepting `failed`. Its allowlist entry and its `gap` go, and its rule is kept without `gap`. It and `shop-headcount-per-manager` each get a wrong answer that must fail.
- **Measurement**, billed, run by the orchestrator: 24 cases on Haiku, Sonnet and Opus, `--repeat 5`, `--execute`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. Estimate about 6.0 USD. A free Groq run, before and after.

## Impact

- Specs: `model-prompt`, `prompt-builder`, `eval-harness`.
- Code: `packages/model/src/prompt.ts` (`JOIN_RULES`, four version tables), `packages/model/src/select.ts` (one line, id), `packages/model/src/types.ts` (`PromptId`, the selection id type); the tests that pin texts, lengths, hashes or ids; `packages/evals/cases/aw-units-by-category-too-deep.json`, two `.wrong.json` files, the lint allowlist and the tests that list it; `docs/model.md`, `CHANGELOG.md`.
- Unchanged: `TABLE_RULES`, the catalog text, `parse.ts`, `promptLimits`, `selectionLimits`, `MAX_JOIN_DEPTH`, `MAX_JOINS`, the validator.
- Order: archive after `group-by-identifier`. This change's MODIFIED "The shortened system text" is built on `group-by-identifier`'s version of it. `eval-report-honesty`, written at the same time, owns provider errors and `--debug-raw`. The only shared line is the `aw-units-by-category-too-deep` exception in the `run-evals.test.ts` test "provider failures are results", which this change removes. Whichever change merges second rebases onto it.
