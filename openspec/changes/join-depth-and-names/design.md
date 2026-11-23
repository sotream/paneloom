## Context

The evidence comes from the committed `eval-case-fairness` baseline (`docs/eval-runs/eval-case-fairness`, main `4002806c`) and from the two `group-by-identifier` runs: the first wording on 26 cases at `a7a83322`, and the final wording on 7 cases, both with `--debug-raw`. The `group-by-identifier` record (its task 5.5) is not committed yet. The numbers below come from its raw reports.

- **`aw-units-by-category-too-deep`.** It passed 5/5 on all three models, but Haiku and Sonnet took a median of 2 attempts. `real-schema-adventureworks` recorded that Haiku "first tried the four joins (`join_limit`), then repaired to a subcategory answer with an assumption" and that Sonnet "also repaired". Opus answered with a clarification, in 1 attempt. The case accepts `status_in [clarification, failed]`. `failed` stays only because `JOIN_RULES` says "at most 4" (`MAX_JOINS`) and never says 3 (`MAX_JOIN_DEPTH`) (`eval-case-fairness` design 7, task 5.2).
- **`shop-headcount-per-manager`, Sonnet run 2** (`generate@78`): `{"component": "BarChart", "query": {"table": "employees", "measures": [{"agg": "count"}], "dimensions": [{"field": "manager_id"}], "filters": [{"field": "manager_id", "op": "is_not_null"}]}, "assumptions": [..., "Managers are shown by their id, not their name.", ...]}`. There is no join, so `uses_join employees`, `uses_column name` and `result_values` fail. The other 14 runs on the three models self-join `employees` and show the name.
- **`aw-avg-list-price-by-product-line`, Haiku** (`select@2`, attempt 0): `{"tables": ["product", "productline"]}\n\nWait, correction: "productline" is not a table in the catalog. …\n\n{"tables": ["product", "productlistpricehistory"]}`. The parser (`parse.ts`, `objects.length >= 2`) returns `multiple_json`. The same pattern also appears in the first Haiku baseline attempt (run 3). `productline` is a column of `product`.

The size bounds: after `group-by-identifier`, `generate` and `edit` with relations and a question allowed have 1 character to spare (10 855 of 10 856, 10 853 of 10 854). The relation families with data checks have 5, plain 13, data checks 17, and the chat kinds 55 or more. The numbers were measured offline from the 56 inputs of `prompt-texts.test.ts`.

## Goals / Non-Goals

Goals:
- the prompt states the depth limit, and `aw-units-by-category-too-deep` passes without accepting `failed`;
- a grouping per a key of the base's own table shows the name through a self-join;
- the selection answer is one JSON value;
- no bound move, and no rule lost.

Non-goals:
- `TABLE_RULES`, the catalog, the parser, the validator and the limits;
- provider errors and `--debug-raw` of every attempt (`eval-report-honesty`);
- charts per person with a repeated name (`group-by-identifier` Open Questions 2).

## Decisions

### 1. The depth line

In the chain line, `(a chain)` becomes `(a chain of at most 3 joins from the base)`. The chain line is where the model decides how far to go, so the limit sits there. It uses the validator's own measure (steps from the base) in the prompt's word ("joins"). The total of 4 stays in the first line: both limits are true, and they say different things.

Nothing is added about what to do when the request is deeper. The clarification line ("cannot be given without a choice from the user", the case's cited rule) and the assumptions line ("what is excluded") already cover the two passing paths: a question, or the subcategory answer with an assumption. Opus already takes the first path, and the repaired Haiku and Sonnet runs took the second. Adding more would cost characters that are not there.

A test takes the number from `MAX_JOIN_DEPTH`, so the text cannot drift from the code.

### 2. The name through a self-join

The base line ends `group by a column of the "one" side, joined even when it is the base table (members per referrer). Unmatched base rows stay as one empty group.`

- **Where.** The miss was in a relation family and is about a join. The base line is the one that says how to group per row of the "one" side, so the clause goes there (`[J]`, relation families only). `TABLE_RULES` stays as it is: the miss is a chart, and the identifier line is about tables.
- **What it says.** The "one" side is reached by a join, also when that side is the base table. Grouping by the base's own key column (`manager_id`) without the join is the miss: it groups correctly but has no name. The identifier line already asks for the id beside the name in a table. A chart gets the name as its one dimension.
- **The example** is from a library (members per referrer), the domain of the other join examples. It names nothing of `shop` (`eval-measurement`, "Rule for changing the generate prompt").
- **Rejected:** "(members per referrer joins members as referrer)", +27 characters with no room. "never by the key alone": the identifier line allows the id in a table, so this would contradict it.

### 3. The cuts that pay for it

| Line | Change | Characters |
| --- | --- | ---: |
| base | `, joined even when it is the base table (members per referrer)` | +62 |
| chain | `(a chain) to a table that the base or a joined table holds a key to, by the relations;` becomes `(a chain of at most 3 joins from the base) to a table it holds a key to;` | -14 |
| `via` | `"as" (lowercase letters, digits and "_", starting with a letter) is needed` becomes `"as" (an alias) is needed` | -49 |
| **net** | | **-1** |

No meaning is lost:
- **"the base or" in the chain line.** The line is about a chain, a join through a table already joined. A direct join from the base is the first join line.
- **"by the relations".** The first join line already says `{ "from", "to" } means "from" holds a key to "to"; no other relation exists`. "holds a key to" has only that meaning.
- **The alias form.** The query line says "An alias is lowercase letters, digits and "_", starting with a letter", and `joinSchema.as` is the same `ALIAS` (`packages/catalog/src/schema.ts`). "(an alias)" points at that definition. The `prompt-diet` review restored the format because the diet had dropped it altogether. Here it is kept by reference, and the scenario "The alias form is still said" pins it. `shop-headcount-per-manager` (a self-join, so `as` is needed) and `shop-orders-by-city-ambiguous` (`via`) are in the measured set.

Lengths, a question allowed (bound: 78 % of the length before `prompt-diet` for `generate` and `edit`, 81 % for chat):

| Message | After `group-by-identifier` | After | Bound | Spare |
| --- | ---: | ---: | ---: | ---: |
| `generate` plain | 9 146 | 9 146 | 9 159 | 13 |
| `generate` relations | 10 855 | 10 854 | 10 856 | 2 |
| `generate` data checks | 10 470 | 10 470 | 10 487 | 17 |
| `generate` both | 12 179 | 12 178 | 12 184 | 6 |
| `edit` relations | 10 853 | 10 852 | 10 854 | 2 |
| `chat` relations | 13 913 | 13 912 | 14 072 | 160 |
| `chat` scoped plain | 11 977 | 11 977 | 12 032 | 55 |

Every repair and every message with no question allowed has more than 160 to spare. The `shop` chat cases (both family) get 1 character shorter, so the room for the schema of `group-by-identifier` holds. The next `[J]` or `[]` rule still needs a cut or a bound move.

### 4. `select@3`: the prompt, not the parser

After the output-contract line, one line: `Check every name against the catalog before you answer, and answer once: never a second, corrected JSON value after the first.` (126 characters, 127 with its line feed).

- The miss has two steps. Haiku names a column (`productline`) as a table, then notices and writes a correction. The line covers both: check the names first, and write the answer once.
- The selection prompt has no `prompt-diet` bound. The 127 characters come out of the catalog room of `budgetChars` 20 000. The largest measured selection prompt is about 15 100 characters (AdventureWorks), so every table stays listed.
- **The parser could accept it.** `parseSelection` could take the last of several JSON values. The risk is small: names are filtered to the catalog, step 2 is validated, and the order fallback exists. But this would read a self-correction as intended, and it would also accept two unrelated values. It would also change `output-parsing` for one caller. The owner asked for the prompt fix, so the parser stays. If the line does not stop the pattern, the parser change is the follow-up (Open Questions 2).

### 5. Ids

The join lines are `[J]`, so only the four relation tables move. Each takes the next free number, in the existing family order: `joinPromptVersions` 79 (chat 77), `signalJoinPromptVersions` 80 (78), `clarifyJoinPromptVersions` 81 (79), `clarifySignalJoinPromptVersions` 82 (80). The plain and data-check tables keep their ids and hashes, which makes it visible that their text did not change. `select@3` is new. `PromptId` keeps every earlier id. The numbers were checked against `packages/model/src/types.ts` and the open changes: the highest in use are `generate@78` and `chat@76`.

### 6. Cases

- `aw-units-by-category-too-deep`: the first `any_of` branch `status_in [clarification, failed]` becomes `status` `clarification`. The other two branches (subcategory with an assumption, `transactionhistory`) stay. `rule.gap` goes, while `rule.quote` and `rule.names` stay. The lint allowlist entry `no-failed` goes, and the allowlist has two entries.
- New wrong answers: the four-hop join for `aw-units-by-category-too-deep`, and the Sonnet answer (by `manager_id`, no join) for `shop-headcount-per-manager`. Both must fail.
- `run-evals.test.ts` "provider failures are results": the `aw-units-by-category-too-deep` exception goes. That test is also the topic of `eval-report-honesty`. This change touches only that exception.

### 7. Measurement

**Cases (24).** Each fix's target, plus guards near the changed lines:

- Depth (chain line): `aw-units-by-category-too-deep` (target); `aw-top-subcategories-units` (exactly 3 joins, the limit); `aw-headcount-by-department`, `aw-inventory-by-location`, `shop-revenue-by-category` (chains); `shop-revenue-by-region` (the empty-group sentence); `shop-orders-by-city-ambiguous` (`via`); `shop-order-count-no-join` (no join); `chat-join-add-widget`, `chat-join-replace-selected` (chat, unscoped and scoped).
- Name through a join (base line, `as`): `shop-headcount-per-manager` (target); `shop-customer-order-totals`, `shop-top-customers-table`, `shop-relation-name-injection`, `shop-segment-category-matrix`, `aw-top-vendors-by-spend`, `erp-stock-by-warehouse`.
- Selection (`select@3`): `aw-avg-list-price-by-product-line` (target); `aw-orders-by-status-ambiguous`, `aw-unanswerable-web-traffic` (selection clarifications); `ent-shipments-by-carrier`, `ent-view-account-revenue` (heavy tier, a view); `ent-unanswerable-carbon`, `erp-unanswerable-satisfaction` (medium and heavy, no table).

The set covers all 8 AdventureWorks cases above and 5 selection-tier cases. Every case runs with `--execute`, because most have `result_values`.

**Anthropic.** `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`, on `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`. The `aw-*` cases go through `scripts/adventureworks.mjs`.

**Estimate.** These are the tokens of the same 24 cases on the `eval-case-fairness` baseline, at the rates of that record:

| Model | Baseline tokens, USD | Plus 10 % |
| --- | ---: | ---: |
| Haiku | 0.12 | 0.13 |
| Sonnet | 1.90 | 2.08 |
| Opus | 3.48 | 3.83 |
| **Total** | **5.50** | **6.04** |

For comparison, `group-by-identifier` measured 26 cases at 4.88 USD. Its targeted rerun of 7 cases cost 1.05. With the owner's 10 USD for this change, about 4 USD is left for one fix round, a targeted rerun of the affected cases.

**Groq, free.** `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `--provider openai-compatible`, `MODEL_ALLOW_REMOTE=true`, `GENERATE_ATTEMPTS=1`, `--execute`, `--debug-raw`, with `OPENAI_COMPAT_MIN_INTERVAL` as in `2026-11-21-models`.
- The "before" runs on a worktree at `6752d0e2`, so it does not wait for a merge.
- The "after" runs on `main` with the change.
- The free tier allows about 200k tokens per model per day. An AdventureWorks run takes about 14k tokens and a `shop` run about 4k, so one repeat of the 24 cases is about 175k.
- `--repeat 2` (Open Questions 1). A stopped run resumes the next day with the cases it did not finish, and the record says so.

**Acceptance** (`eval-measurement`; owner rule: every failure gets a root cause):
1. `aw-units-by-category-too-deep` passes 5/5 on each Anthropic model under the stricter case. No run of it has a `join_limit` attempt in `--debug-raw`.
2. `shop-headcount-per-manager` passes 5/5 on each Anthropic model.
3. `aw-avg-list-price-by-product-line` passes 5/5 on Haiku, and no selection answer in the 360 runs is `multiple_json`.
4. No case at 5/5 on a model in its latest record drops below 5/5 on it. The latest record is `group-by-identifier` for the 15 cases it measured and `eval-case-fairness` for the other 9. There is no tolerance.
5. On each Groq model, no case drops by more than one run of two between before and after, and no target drops.
6. Every failed run, Anthropic and Groq, has a root cause from `--debug-raw` in the record, saying whether it traces to the chain line, the base line, the `via` line, the selection line, or a known earlier miss (`aw-orders-by-status-ambiguous` "Work orders" on Sonnet, for example). A miss caused by new text gets a wording fix and a new targeted run, not a rerun.

`paneloom-eval compare --current` is not used. The "before" spans two records, and split reports wait for the CI gate change (after 1 December).

## Amendment after measurement

The miss: Haiku on `shop-top-customers-table` wrote `{"field":"id","alias":"customer_id"}` without `table` on a query with base `orders` joined to `customers`, so it grouped by `orders.id`. Root cause: a gap that was there before this change. The column line said that "a column of a joined table carries table", and `TABLE_RULES` shows `member_id` as the example of a key, so a bare `id` read as the base's own. Nothing said that the id of a joined table is such a column too.

The fix, in the column line of `JOIN_RULES` (-6 characters): `Any column of a joined table, its id too, carries "table": the name of the join, also in a filter; a column of the base has none.` The four relation tables move to `generate` 83 to 86 and chat 81 to 84, in the order of decision 5. Lengths: `generate` relations 10 848, both 12 172, `edit` relations 10 846, `chat` relations 13 906 and both 15 230. The rerun is task 4.4a.

## Risks / Trade-offs

- **2 characters to spare.** The next `[J]` or `[]` rule needs a cut or a bound move.
- **"(an alias)" is a cut of measured words.** The guards with `as` and `via` measure it. If an `as` issue shows up, the words come back, and the bound must move by 50.
- **The depth line could make models refuse at exactly 3.** `aw-top-subcategories-units` is exactly 3 joins and guards it.
- **The selection line could make Haiku slower or pick fewer tables.** The selection guards check `selection_chosen_includes`.

## Open Questions

1. **For the owner: Groq scope.** At `--repeat 5`, the 24 cases take about 880k tokens per side per model, about 4 to 5 days per side at the free daily limit. Recommendation: the three models in parallel (each has its own limit) at `--repeat 2`, about 2 days per side, with the "before" started now on `6752d0e2`. Option: `gpt-oss-120b` only at `--repeat 5`, about 9 days.
2. **For the owner: the parser.** Should `parseSelection` take the last JSON value when the selection answer has several? Recommendation: no, not in this change, so that the measurement shows what the prompt line does. Decide after the measurement if `multiple_json` is still seen.
3. **For the owner: the `as` cut** (decision 3). Recommendation: accept it. The other option is a bound move of +50 on `generate` and `edit` with relations, to at most 78.4 %.
