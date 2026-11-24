## Context

`shop-customer-order-totals` ("Each customer with the total of their orders.") expects 60 customers, or 61 rows with the empty group. Ids 21 and 51 are both "Dana Smith", with 412.5 and 555 (`eval-case-fairness`, "Customer totals count each customer once"). On the baseline at `4002806c` it passes 2 of 5 runs on Haiku, 1 of 5 on Opus and 5 of 5 on Sonnet. Every failed run groups by `customers.name` alone.

What the prompt says today:
- Nothing in the shared rules says how a table per person or item is grouped.
- The second join line ends: "To total or count the "many" side per row of the "one" side (each customer with the total of their orders), start from the "many" side and group by a column of the "one" side." A name is "a column of the one side", so the line allows the mistake.
- The data-check line names `duplicates` for "an identifier column". `customers.name` is not id-like (`idLikeColumns`), and it is matched by `PERSONAL`, so it gets no data check.

Joins compile to a many-to-one `LEFT JOIN` (`query-joins`). The 150 of orders with no customer therefore form one row with an empty key. The answers that say "orders without a customer are not listed" state something false about their own result.

## Goals / Non-Goals

Goals:
- a table per person or item is grouped by its id, with the name beside it, in every kind and family;
- answers stop saying that unmatched rows are left out;
- the change is measured on Anthropic and on three Groq models, before and after.

Non-goals:
- charts: a `BarChart` has one dimension, so the id cannot sit beside the name there;
- a new data check;
- a change to the catalog text, the compiler or the join type.

## Decisions

### 1. The wording and its place

The new line, word for word (150 characters, 151 with its line feed; the first wording, 142 and 143, is in "8. After the measurement"):

`- A table per recorded person or item groups by its id and shows its name beside it, as two can share a name: loans per member has member_id and name.`

- **Place.** In `TABLE_RULES`, directly after the records line ("- A list of records …") and before the library table example. These are the lines about how a `DataTable` is built. It is a `[]` line: every kind, family and question setting.
- **"A table".** The rule covers a list and a ranking. It does not cover a chart, which has one dimension. A chart grouped by id would show ids as labels, and one with two dimensions fails validation. The owner asked for "a list, ranking or chart". Leaving charts out is a deliberate narrowing (Open Questions 2).
- **"per person or item".** This matches the owner's examples: a customer and an employee are persons, a product is an item. It does not name a category, a department or a region, which are labels rather than things with their own record. The eval cases on those get an id reading anyway (decision 5), because a model may generalise.
- **The reason is in the line** ("as two can share a name"). Opus knew the reason and still grouped by name, so the line gives the reason and an explicit rule ("groups by its id").
- **The example.** "loans per member has member_id and name" comes from a library, as the join examples do. No case uses a library schema (`packages/evals` has no `loans` or `member`), and the line names no table, column or value of `shop`, the dataset where the problem was found (`eval-measurement`, "Rule for changing the generate prompt").

Shorter versions lose something:
- without the reason (about 110 characters), the model has a rule but no way to tell where it applies;
- without the example (about 100 characters), the rule is abstract, while every other rule of this block has a cross-domain example.

A stronger version ("never by the name alone", +35) does not fit even the moved bounds on the relation families.

### 2. The empty group (task 3 of the brief)

At the end of the second join line, in the relation families only (45 characters):

`Unmatched base rows stay as one empty group.`

The answers' false assumption came from a join query, and only the relation families have joins, so the sentence goes there. It is cheap. It also tells the model what its own result holds, so an assumption that says the rows are left out becomes a visible contradiction. Whether to filter the empty group out stays the model's choice. The cases accept both, as `eval-case-fairness` decided.

### 3. Sizes, and why the bound moves

The baseline is `main` at `4002806c`, after `catalog-top-when-asked`. The lengths are measured offline from the 56 system messages of `tester-prompt-diet.test.ts`, plus the new characters (+151 everywhere, +45 more in the relation families; the table below is the first wording, +143).

| Message, a question allowed | Now | Before `prompt-diet` | Shorter now | After | Shorter after |
| --- | ---: | ---: | ---: | ---: | ---: |
| `generate` plain | 8 995 | 11 743 | 23.40 % | 9 138 | 22.18 % |
| `generate` relations | 10 659 | 13 918 | 23.42 % | 10 847 | **22.06 %** |
| `generate` data checks | 10 319 | 13 446 | 23.26 % | 10 462 | 22.19 % |
| `generate` both | 11 983 | 15 621 | 23.29 % | 12 171 | 22.09 % |
| `edit` (2 shorter than `generate`) | | | | | 22.07 % to 22.20 % |
| `chat` plain | 12 023 | 15 136 | 20.57 % | 12 166 | 19.62 % |
| `chat` relations | 13 717 | 17 374 | 21.05 % | 13 905 | 19.97 % |
| `chat` data checks | 13 347 | 16 839 | 20.74 % | 13 490 | 19.89 % |
| `chat` both | 15 041 | 19 077 | 21.16 % | 15 229 | 20.17 % |
| `chat` scoped plain | 11 826 | 14 855 | 20.39 % | 11 969 | **19.43 %** |

The repairs and every message with no question allowed stay within the old bounds:
- `repair` and `edit-repair`: at least 23.24 % shorter;
- `chat-repair`: at least 20.55 %;
- no question allowed: at least 23.7 %.

The tightest before were 34 characters to spare (`generate` and `edit`, data checks) and 58 (chat scoped, plain). The new text needs 143 to 188. To keep the old bounds, about 155 characters would have to come out of `[]` lines, and the same out of the chat lines. These were looked at and rejected:
- "A bucket makes a dimension a time dimension." (45): it defines "time dimension", which the catalog lines of `KpiCard`, `LineChart` and `BarChart` use;
- the Filter example "No filter by book title …" (84): the filter cases were fixed with it (`filter-rule-and-case-fixes`);
- the polarity example (117): the direction cases depend on it, and "The rules are still there" holds it;
- the period example `such as { "said": … }` (49): the `periodReading` record was measured with it.

Each of these removes a measured rule or example, so none is safe. Together they would also need a full rerun of their cases. **The bound must move.** The smallest move that holds:
- `generate`, `repair`, `edit`, `edit-repair`: at most 78 % (at least 22 % shorter). Tightest: `generate` relations at 10 855 against 10 856, 1 to spare (first wording 10 847, 9).
- chat kinds: at most 81 % (at least 19 % shorter). Tightest: chat scoped plain at 11 977 against 12 032, 55 to spare (first wording 11 969, 63).

With 9 characters to spare, the next rule will need a cut or another move. That is said here so that it is not a surprise.

Room for the schema, estimated: the `shop` chat cases are in the "both" family, so +188. The largest first prompt goes from 20 089 to about 20 285, against a new limit of 20 300. The tightest `simple`-tier spare goes from 4 411 to about 4 215, against a new floor of 4 200. The implementer measures both.

### 4. The `duplicates` signal on name columns: not now

The recommendation is the rule alone. The reasons:

1. **The rule must not depend on today's data.** A dashboard is saved and run again. A name that is unique today repeats when the next "Dana Smith" signs up. A signal would make the grouping conditional ("when the name lists duplicates, group by id"), which is the wrong rule. Grouping by id is right whatever the data holds.
2. **It reaches fewer prompts.** Data checks are only in the data-check families with `qualitySignals` on, and `duplicates` is only counted for tables of at most 100 000 rows. The rule is in every prompt.
3. **Every such column is `PERSONAL`.** The pattern matches a whole-word `name`, `title`, and `customer_name`, `full_name`, `contact_name` and the like. `quality-signals` keeps every `PERSONAL` column out of every data check: `idLikeColumns` skips them, and so do the catalog `unique` and `hasNegative`. A count of repeats is not a value, and no row value would leave. But it is still a new fact about a `PERSONAL` column sent to the model (that two people share a name), read by a new query over that column. The owner's decision of 2026-11-16 lets code-only profiling ignore `PERSONAL`. It does not cover model egress beyond `city`, so the signal would need its own owner decision and a `quality-signals` change.
4. **Cost.** It needs an introspection change, a cache field and a wording change of the data-check line (about 40 characters), on top of a bound that already has to move.

Where the signal could help later: charts. A bar chart per person cannot show the id. An assumption that two people share a name and are shown as one bar would need to know that names repeat. If the measurement shows chart misses, that is a follow-up with its own owner decision.

### 5. Cases that accept the id

A model that follows the rule builds `[id, name, value]` rows. Eight cases that group per person, item or place check only `[name, value]`, and `result_values` compares row lengths, so the correct table would fail. Each gains an `any_of` reading with the id, with `anyColumnOrder`, in the manner of `shop-top-customers-table` (`eval-case-fairness`). The ids come from hand-written SQL, and each new alternative has a known answer. A reading by name alone still passes, so no check is loosened, and no scripted answer changes.

Not given an id reading:
- cases grouped by a column with no record of its own (`host`, `owner`, `city`, `carrier`, `department` in `hr_employee_snapshot`, `market`);
- the cases that already have one (`shop-customer-order-totals`, `shop-top-customers-table`);
- the two-dimension matrix `shop-segment-category-matrix`, which is a guard: an added category id there is a finding to read, not a reading to accept.

### 6. Ids

The identifier line is in all 56 system messages, so every table moves to the next free numbers:
- `generate`, `repair`, `edit` and `edit-repair` go from 55–62 to 63–70;
- `chat` and `chat-repair` go from 53–60 to 61–68.

The family order is unchanged. No open change or pull request uses these numbers: `openspec/changes` was searched, and the only open pull request (#585) does not touch prompts. The old ids stay in `PromptId` and are never built again. The hashes are recorded again.

### 7. Measurement

**Cases (26).** Target cases, one row per person, item or place, with an id in the schema:
1. `shop-customer-order-totals`
2. `shop-top-customers-table`
3. `shop-headcount-per-manager`
4. `shop-relation-name-injection` (per warehouse)
5. `shop-revenue-by-category`
6. `aw-top-vendors-by-spend`
7. `aw-top-subcategories-units`
8. `aw-inventory-by-location`
9. `aw-headcount-by-department`
10. `aw-revenue-by-territory`

Guards, where the rule must change nothing or must not over-reach:
- `shop-revenue-by-region`: a join with the empty group, for the new sentence;
- `shop-segment-category-matrix`: two dimensions;
- `infra-disk-table`, `infra-top-3-cpu-hosts`, `infra-avg-cpu-by-host`: `host` has no id of its own; a table, a ranking and a chart;
- `crm-owner-leaderboard`, `crm-won-amount-by-owner`: `owner` is text; a ranking and a chart;
- `crm-won-amount-per-customer`, `crm-customer-lifetime-value`: questions; a name column must still not stand in for a customer;
- `crm-recent-leads`, `hd-latest-tickets-table`: lists of records;
- `erp-stock-by-warehouse` (by city), `ent-shipments-by-carrier`, `ent-overtime-by-department`: the medium and heavy tiers;
- `chat-join-add-widget`, `chat-join-replace-selected`: the chat kinds, unscoped and scoped.

**Anthropic.** One run after the change on `main`, of the 26 cases on `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`:
- `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`;
- the AdventureWorks cases go through `scripts/adventureworks.mjs`.

The "before" is the full baseline at `4002806c`, which has the same ids (`generate@55`–`@62`, `chat@53`–`@60`) and holds all 26 cases. It is not run again.

**Groq free tier.** The same 26 cases before (on `main` now) and after (on `main` with the change), on `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` and `openai/gpt-oss-120b`:
- `--provider openai-compatible`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--execute`, `--debug-raw`;
- `OPENAI_COMPAT_MIN_INTERVAL` as in `2026-11-21-models`.

The "before" can run while the change is being implemented. A model's free-tier daily token limit may stop a run. A stopped run is resumed on the next day with the cases it did not finish. Repeats are never cut silently: the record says so.

**Estimate.** From the latest committed token counts of these 26 cases:

| Model | USD |
| --- | ---: |
| Haiku | 0.11 |
| Sonnet | 1.51 |
| Opus | 3.12 |
| Groq | 0 |
| **Total** | **4.74** |

With 10 % for the longer prompt and noise, it is about 5.2 USD. The owner's cap is 55 USD, with 43.84 spent and a stop at 52. After this run the total is about 49.0. The lead runs Haiku, then Sonnet, then Opus, and checks the running total before Opus. If Opus would pass 52, it is not started. Time: about 30 minutes on Anthropic. On Groq, the calls are 20 to 45 s apart, so each model takes about 1 to 2 hours per side, with the three models in parallel.

**Acceptance.** These follow `eval-measurement`; owner rule: every failure gets a root cause.
1. `shop-customer-order-totals` is at least 4 of 5 on each Anthropic model (from 2/5 Haiku, 1/5 Opus; Sonnet stays 5/5).
2. No case at 5 of 5 on a model in the baseline drops below 5 of 5 on it. There is no tolerance for one lost run.
3. On each Groq model, no case drops by more than one run between before and after, and `shop-customer-order-totals` does not drop.
4. Every failed run, Anthropic and Groq, has a root cause from `--debug-raw` in the record. The cause says whether it traces to the identifier line, to the empty-group sentence, or to something known from an earlier record. A miss caused by the new text needs a wording fix and a new targeted run, not a rerun.
5. `paneloom-eval compare --min-repeat 5 --require-gain --current` of the Haiku run against the baseline's 26 cases passes.

### 8. After the measurement

The measurement of the first wording (main at `a7a83322`) took `shop-customer-order-totals` to 5 of 5 on all three models and found a drop on Haiku: `crm-won-amount-per-customer` went from 5 of 5 to 3 of 5. Its cause is in the wording. The ASK line 2 says that "cost per patient", with no patient column, is a question; the identifier line used the same example, "cost per patient has patient_id and name", and told the model that such a table is built. The line now reads:

`- A table per recorded person or item groups by its id and shows its name beside it, as two can share a name: loans per member has member_id and name.`

- "recorded" says that the rule is for a person or item that a table records, the case of ASK line 2; where nothing records the thing, ASK line 2 still asks.
- The example is from a library (the join examples are too), no longer the clinic of the ASK example, so the two examples do not point at each other.
- It costs 8 characters (150, 151 with its line feed). The bounds of decision 3 hold: `generate` relations 10 855 against 10 856 (1 to spare), `edit` relations 10 853 against 10 854 (1), `generate` both 12 179 against 12 184 (5); chat scoped plain 11 977 against 12 032 (55). The largest `shop` chat prompt is 20 285 (limit 20 300) and the smallest spare 4 215 (floor 4 200). The next rule needs a cut or another move.
- The eight tables move up by eight again: `generate` 71 to 78, chat 69 to 76. `generate@63` to `@70` and `chat@61` to `@68` are no longer built.
- Opus on `shop-relation-name-injection` went from 5 of 5 to 3 of 5. That is a case fault: the answer that follows the new rule has `warehouses.id`, the name, the city and the count, and no reading had 4 cells. The case gets a third reading, `[id, name, city, count]` (eval-harness, "Cases accept the id beside the name").

## Risks / Trade-offs

- **Over-reach.** A model may add an id to a table per category or per department. The id readings of decision 5 accept that, so it costs nothing in the evals. A person sees one more column. The guards show whether it spreads to the matrix and to lists of records.
- **Charts are not fixed.** A bar chart per person still merges two people with one name. The rule says "a table". That is the honest limit of one dimension (Open Questions 2).
- **9 characters to spare.** The next prompt rule needs a cut or another bound move.
- **Groq limits.** The free tier may not finish 26 × 5 in one day per model. The record says what ran.

## Open Questions

1. **For the owner: move the bounds to 78 % and 81 %.** With the bounds kept at 77 % and 80 %, the rule does not fit. Every possible cut removes a measured rule or example (decision 3). Quality first says move them.
2. **Charts.** Should a chart per person, which cannot show the id, say in an assumption that two people with one name share a bar? That needs a signal (decision 4) and an owner decision on `PERSONAL`. Default: not in this change.
