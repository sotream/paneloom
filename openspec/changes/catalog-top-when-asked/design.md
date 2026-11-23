## Context

`BarChart` has an optional `top` prop: an integer from 3 to 20 (`bar-chart-contract` "BarChart props"). When a widget sets no `top`, the chart shows as many bars as its height allows. The eval check `result_values` reads min(`query.limit`, `top`) rows for a BarChart that is not in natural order (`packages/evals/src/checks.ts`, `shownRows`). So a `top` the person never asked for hides categories from the result, and the check fails.

This is the current BarChart `usage`, word for word from `catalog.ts`, `catalog.v2.json` and `prompt-builder` "The catalog description". It is 373 characters:

> One measure over one dimension without a bucket (a trend over time is a LineChart) and at most 50 categories, so a query limit of 50 or less. Bars sort largest first; categoryOrder natural keeps the query order; top is how many bars show before the rest is folded into Other. summable only for a count or a total, never an average, a ratio or a percentage, nor when unsure.

`top` is the only prop of this kind in the catalog. `DataTable` has no `top`, because its rows come from the query's `limit`, and no other component folds categories.

## Goals / Non-Goals

Goals:
- the model sets `top` only when the request names a count ("the top 5", "the ten largest") and leaves it out otherwise;
- every system message stays within the `prompt-diet` size bounds;
- one new id per text.

Non-goals:
- no change to `top` itself, to its default, or to the chart's folding;
- no new case;
- no change to the system rules of `model-prompt`.

## Decisions

### 1. The wording

Old (63 characters): `top is how many bars show before the rest is folded into Other.`

New (82 characters): `top, set only when the request names how many, is how many bars show before Other.`

This is the RCA's wording. The note becomes 392 characters, within the 400 limit. Longer versions were measured and do not fit:

| Version | Characters added | Note length |
| --- | ---: | ---: |
| "top is …; set it only when the request names how many (top 5)." | +53 | 426 |
| "top, set only when the request names how many, is how many bars show before the rest folds into Other." | +39 | 412 |

Both are over the 400 limit, and the first would also leave 0 characters under the 23 % bound. The new wording has:
- no table, column or value of the AdventureWorks dataset;
- no number;
- no example.

So it meets `eval-measurement` "Rule for changing the generate prompt" (no wording from the dataset where the problem was found). "Leave it out otherwise" follows from "only when", so the note does not say it again.

The MODIFIED requirement copies the living one whole, with its scenarios. It changes the BarChart row and the length in "Shorter" (2 922 to 2 941), and it adds the scenario "The BarChart block says when to set top". OpenSpec 2.1 `--strict` warns when the body of a MODIFIED requirement that is already over 500 characters grows. To keep the body from growing, the aside "(so it cannot drift from the validator)" was dropped from the first sentence. It gave a reason and stated no behaviour; the scenario "Matches the generated file" still states the behaviour.

### 2. Ids

The catalog text is in all 56 system messages (7 shapes, 4 families, a question allowed or not), so every table moves to the next free numbers:
- `generate`, `repair`, `edit` and `edit-repair` go from 47 to 54 to 55 to 62;
- `chat` and `chat-repair` go from 45 to 52 to 53 to 60.

The order of the families is the same as in `prompt-diet`. No other change or open branch uses these numbers: `openspec/changes` was searched, and the only open pull request (#585) does not touch prompts. The 56 hashes and the hash tables of `join-prompt.test.ts` and `selection-fit-same.test.ts` are recorded again. No old text is rebuilt, as in `prompt-diet`.

### 3. Size margins

These were measured offline on `main` at `99c697a6` by building the 56 system messages of `tester-prompt-diet.test.ts` and replacing the old phrase with the new one. Every message holds the phrase once, so each is +19 characters. Bounds: `generate`, `edit` and their repairs at most 77 % of the length before `prompt-diet`; the chat kinds at most 80 %. "Spare" is how many characters each message can still grow.

| Kind | Question | plain | relations | data checks | both |
| --- | --- | --- | --- | --- | --- |
| `generate` | allowed | 8 995 (23.40 %, 47 spare) | 10 659 (23.42 %, 57) | 10 319 (23.26 %, **34**) | 11 983 (23.29 %, 45) |
| `edit` | allowed | 8 993 (23.41 %, 47) | 10 657 (23.42 %, 58) | 10 317 (23.26 %, **34**) | 11 981 (23.29 %, 45) |
| `repair` / `edit-repair` | allowed | 7 659 / 7 657 (25.2 %, 224) | 9 323 / 9 321 (24.9 %, 235) | 8 983 / 8 981 (24.8 %, 211) | 10 647 / 10 645 (24.6 %, 222) |
| `generate` … `edit-repair` | none | 6 433 to 6 440 (26.3 %, 283+) | 8 097 to 8 104 (25.7 %, 294+) | 7 757 to 7 764 (25.6 %, 270+) | 9 421 to 9 428 (25.2 %, 281+) |
| `chat` | allowed | 12 023 (20.57 %, 85) | 13 717 (21.05 %, 182) | 13 347 (20.74 %, 124) | 15 041 (21.16 %, 220) |
| `chat` scoped | allowed | 11 826 (20.39 %, **58**) | 13 520 (20.90 %, 154) | 13 150 (20.58 %, 96) | 14 844 (21.03 %, 192) |
| `chat-repair` | allowed | 10 687 (21.60 %, 217) | 12 381 (21.98 %, 314) | 12 011 (21.67 %, 256) | 13 705 (22.01 %, 352) |
| chat kinds | none | 7 612 to 7 809 (25.7 %, 579+) | 9 306 to 9 503 (25.4 %, 675+) | 8 936 to 9 133 (25.2 %, 617+) | 10 630 to 10 827 (25.0 %, 714+) |

The tightest margins:
- `generate` and `edit` with data checks and a question allowed: 23.26 % shorter, 34 characters to spare;
- `chat` scoped, plain, with a question allowed: 20.39 % shorter, 58 characters to spare.

`describeCatalog()` goes from 2 922 to 2 941 characters.

On the schema budget: the tightest `simple` case had 4 456 characters to spare after `prompt-diet`, so it has about 4 437 now (at least 4 400). The largest `shop` chat prompt is about 20 063 characters (at most 20 100). The engineer measures both offline and pastes the numbers into the pull request.

### 4. Measurement (the lead, billed)

**The cases.** The set is `aw-chat-add-scrap-by-reason` plus every case whose checks name `BarChart` or whose expected result has more than 10 rows. The list was found by scanning `packages/evals/cases/*.json`. `ent-fallback-timeout` is offline-only and is skipped with a real provider. That leaves 36 cases:

- **AdventureWorks, `--execute` through `scripts/adventureworks.mjs` (9):**
  - `aw-chat-add-scrap-by-reason` (16 rows)
  - `aw-headcount-by-department` (16 rows)
  - `aw-inventory-by-location` (14 rows)
  - `aw-online-orders-per-month-2024` (12 rows, LineChart)
  - `aw-revenue-by-territory` (10 rows)
  - `aw-avg-list-price-by-product-line`
  - `aw-top-subcategories-units`
  - `aw-top-vendors-by-spend`
  - `aw-units-by-category-too-deep`
- **`erp` and `enterprise`, `--execute` (5):**
  - `erp-spend-by-supplier-country`
  - `erp-stock-by-warehouse`
  - `ent-overtime-by-department`
  - `ent-shipments-by-carrier`
  - `ent-view-account-revenue`
- **`simple` tier, static as in the latest records (22):**
  - `chat-add-first-message`
  - `crm-filter-by-source`
  - `crm-filter-by-stage-stays`
  - `crm-funnel-by-stage`
  - `crm-leads-by-source-and-stage` (24 rows)
  - `crm-leads-per-week` (13 rows)
  - `crm-won-amount-by-owner`
  - `hd-subject-injection`
  - `hd-tickets-by-channel`
  - `hd-tickets-by-status`
  - `infra-avg-cpu-by-host`
  - `infra-avg-memory-by-cluster`
  - `infra-filter-by-cluster`
  - `infra-readings-per-cluster`
  - `infra-top-3-cpu-hosts` (a count is named: the guard that `top` or `limit` 3 still holds)
  - `shop-avg-customer-age-by-status`
  - `shop-customer-order-totals` (61 rows)
  - `shop-headcount-per-manager`
  - `shop-relation-name-injection`
  - `shop-revenue-by-category`
  - `shop-revenue-by-region`
  - `shop-segment-category-matrix` (21 rows)

**Settings.** `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, defaults otherwise. The models are `claude-haiku-5-5`, then `claude-sonnet-5-5`, then `claude-opus-5-5`. Each model has three invocations:
- the AdventureWorks set through `node packages/evals/scripts/adventureworks.mjs -- paneloom-eval run … --execute`;
- the `erp` and `enterprise` set with `--execute` on a throwaway PostgreSQL bound to 127.0.0.1;
- the `simple` set static.

The simple tier stays static, so its records compare with the latest ones. A static run skips `result_values`, so a folded `top` shows there only through `limit_at_most`. The cases where a fold changes the result are the AdventureWorks, `erp` and `enterprise` ones.

**Estimate.** Per-case tokens come from the latest records of the same cases:
- simple: `prompt-diet/run2/*-s`;
- `erp` and `enterprise`: `prompt-diet/run2/*-n`;
- AdventureWorks: `real-schema-adventureworks/*-aw`.

They are scaled to 5 runs and priced at the rates of `prompt-diet` (USD per million tokens, input / output / cache read: Haiku 0.10 / 0.50 / 0.01, Sonnet 2 / 10 / 0.10, Opus 4 / 20 / 0.20):

| Model | Input | Output | Cache read | USD |
| --- | ---: | ---: | ---: | ---: |
| Haiku 5.5 | 0.74 M | 0.16 M | 0.73 M | 0.16 |
| Sonnet 5.5 | 0.70 M | 0.08 M | 0.70 M | 2.31 |
| Opus 5.5 | 0.67 M | 0.08 M | 0.69 M | 4.40 |
| **Total** | | | | **about 6.9 (6 to 8.5 with variance in output length)** |

**Budget.** The shared cap is 55 USD and the run stops at 52. 28.84 USD is spent, so 23.16 USD is left before the stop line. After this run the total is about 35.7 USD. Run order: Haiku, Sonnet, Opus. The lead stops before any run whose estimate would pass 52 USD.

**Acceptance.** This follows `eval-measurement`, rule 1 of "Accepting a prompt that only gets shorter", applied to this set, plus the gain that "Rule for changing the generate prompt" asks for:
1. No case that passed 5 of 5 on a model in its latest committed record drops below 5 of 5 on that model. The tolerance of `compare` for one lost run does not apply.
2. `aw-chat-add-scrap-by-reason` rises on Haiku and on Sonnet (from 0 of 5 and 2 of 5) and stays 5 of 5 on Opus.
3. Every failed run is read from `--debug-raw`, and its root cause goes into the record. A miss caused by the new line needs a wording fix and a new targeted run, not a rerun.
4. The record gives the token sums per model against the latest records.

## Risks / Trade-offs

- **"Before Other" is shorter than "before the rest is folded into Other".** The fold is still named, and the chart behaviour is unchanged. The 400-character limit leaves no room for both.
- **A named count could stop being honoured.** `infra-top-3-cpu-hosts` and `aw-top-*` are in the set to catch this.
- **The static simple tier does not see a fold.** The cases that would show one are the execute-mode ones. A fold in a simple case would also have passed before this change, so nothing is lost.
- **A targeted run, not a full one.** Only one clause of one usage note changes. Every case where a BarChart or a large result is judged is in the set. The other cases see 19 more characters in a part of the catalog that is not about their widget. The owner confirms this scope when approving the change (open question 1).

## Open Questions

1. Does the owner accept a targeted run of these 36 cases, instead of a full run, as the record for this change?
