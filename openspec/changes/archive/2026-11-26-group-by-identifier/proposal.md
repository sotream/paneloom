## Why

The full baseline on `main` at `4002806c` (118 cases, Haiku, Sonnet and Opus, `--repeat 5`, `--execute`) has `shop-customer-order-totals` at 2 of 5 on Haiku and 1 of 5 on Opus. The failed runs group the customers by `customers.name`, so the two customers named "Dana Smith" (ids 21 and 51) become one row of 967.5. Opus writes in an assumption that "two customers with the same name would be shown as one row" and builds it anyway. Sonnet groups by id and name and passes.

The root cause is in the prompt. No rule says that a table per person or item groups by the column that identifies it. The only hint is the join line "group by a column of the "one" side", and a name is such a column. The data checks do not help: `duplicates` is only reported for id-like columns, and `customers.name` is not one (it is also matched by `PERSONAL`).

A side finding from the same runs: several answers say "orders without a customer are not listed". That is false. A join compiles to a `LEFT JOIN` (`query-joins`), so those orders form an empty group, and the case accepts the result with or without it.

## What Changes

- **A prompt rule** in every kind (`generate`, `edit`, `chat` and their repairs) and family, directly after the records line, word for word:
  `- A table per recorded person or item groups by its id and shows its name beside it, as two can share a name: loans per member has member_id and name.`
  It has 150 characters, and its example comes from a library, a domain no case uses ("recorded" keeps it apart from the ASK question about a thing that no table records). It covers a table (a list or a ranking), not a chart: a `BarChart` has one dimension (`model-prompt`, ADDED "The prompt groups a table per person or item by its id"; MODIFIED "The shortened system text").
- **One sentence on joins**, at the end of the second join line, in the relation families only: `Unmatched base rows stay as one empty group.` (45 characters). This fixes the false assumption.
- **No new data check.** A `duplicates` signal on name columns is not part of this change. The design (decision 4) gives the reasons: the rule must hold whatever the data holds today; every such column is `PERSONAL`; and the signal would cost prompt room it does not earn.
- **The size bounds move.** The rule does not fit the `prompt-diet` bounds: there are 34 characters to spare on `generate` and `edit`, and 58 on chat. No cut of an existing line is safe (design, decision 3). The bounds go from at most 77 % to 78 % (`generate`, `edit` and their repairs), and from 80 % to 81 % (chat). The tightest messages become:
  - `generate` with relations and a question allowed: 22.06 % shorter than before `prompt-diet`;
  - chat scoped, plain, with a question allowed: 19.43 % shorter.

  This is the owner's decision (Open Questions 1).
- **Ids.** All eight tables move to the next free numbers: `generate` 63 to 70, chat 61 to 68 (`prompt-builder`, ADDED "Prompt versions of the identifier rule").
- **Cases accept the id beside the name.** Eight cases group per person, item or place and check `[name, value]` rows only. They gain an `any_of` reading with the id, which comes from hand-written SQL. Otherwise a model that follows the rule would fail a correct table (`eval-harness`, ADDED "Cases accept the id beside the name"). No scripted answer changes.
- **Measurement**, billed, by the lead:
  - a targeted run of 26 cases on Haiku, Sonnet and Opus, `--repeat 5`, `--execute`, against the `4002806c` baseline;
  - the same 26 cases before and after on the Groq free tier (`gpt-oss-20b`, `qwen3.8-27b`, `gpt-oss-120b`).

  Estimate: about 5.2 USD, all on Anthropic.

## Impact

- Specs: `model-prompt` (ADDED "The prompt groups a table per person or item by its id" and "The join line says that unmatched rows stay", MODIFIED "The shortened system text"), `prompt-builder` (ADDED "Prompt versions of the identifier rule" and "Size bounds after the identifier rule"), `eval-harness` (ADDED "Cases accept the id beside the name").
- Code:
  - `packages/model/src/prompt.ts` (`TABLE_RULES`, `JOIN_RULES`, the eight tables) and `packages/model/src/types.ts` (`PromptId`);
  - the tests that pin a system text, its length, an id or a hash;
  - eight case files with their `.sql` and `.alternatives.json`;
  - `docs/model.md`, `CHANGELOG.md`.
- The catalog text, `select@2`, `promptLimits`, `selectionLimits`, the introspection and the data checks are unchanged.
- Order: archive after `catalog-top-when-asked` (this change extends its id requirement) and after `eval-case-fairness` (its readings of `shop-revenue-by-category` and `shop-headcount-per-manager` are the ones the id reading copies).
