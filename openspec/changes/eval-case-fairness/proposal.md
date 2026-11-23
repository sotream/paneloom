## Why

An audit of all 118 eval cases (Opus, 2026-11-23, on `feat/real-schema-adventureworks`) found three kinds of fault:

- **A false fact.** `shop-customer-order-totals` expects one row for "Dana Smith" (967.5). The seed has two customers of that name, ids 21 and 51 (412.5 and 555), and plants the duplicate on purpose. The expected rows came from the scripted query, which groups by name.
- **Unfair expectations.** A correct reading fails because the case accepts only one, for example:
  - revenue as `order_items.line_total` where the case wants `orders.amount`;
  - the empty group left out;
  - the planted 250 % memory reading excluded;
  - a three-hop path to product category through `transactionhistory`.
- **Checks that are too loose.** A wrong answer passes, for example:
  - a `filter_on` without `op` or `value`, so `eq false` passes;
  - an unanswerable case that accepts `failed`;
  - two Filter widgets that pass for "the number of leads".

Every expected number the audit recomputed matches the seed. The causes are in how cases are made:

- Expected values are copied from the scripted query.
- A question has no query to execute.
- An offline run passes by construction.
- Nothing ties a case that expects a question to the prompt rule that requires one.

The owner approved fixing all of it, together with four guards that keep it from coming back. `aw-orders-by-status-ambiguous` and the schema-name guard are already done in #628 (`real-schema-adventureworks`). This change builds on them.

**The Haiku execute baseline (on 99c697a6)** found a seed bug and a case bug, fixed in the same change before Sonnet and Opus run:

- The status of a shop order used `g % 4`, as the region did, so all EU orders were cancelled and all APAC orders shipped. The seed now mixes the statuses, and a model that leaves cancelled orders out (a reasonable reading of revenue) is accepted by `shop-revenue-by-region`, `shop-eu-revenue-filter`, `shop-segment-category-matrix`, `shop-revenue-by-category` and `shop-top-customers-table`, if it says so.
- `shop-top-customers-table` grouped only by name; grouping by id and name is correct, so both are accepted.

**The full baseline (on 4002806c)** found, besides model misses, three case or harness faults, fixed before the baseline is accepted:

- `chat-person-means-owner` allowed only owner, name and email; Sonnet's reasonable options with source and stage failed it 0 of 5.
- `shop-eu-revenue-filter` and four sibling cases lacked the reading paid and shipped only (pending and cancelled left out), which Sonnet used.
- `result_values`, `result_row_count` and `result_scalar` judged only the first widget of the component, which failed Opus's three-widget answer to `shop-segment-category-matrix`.

## What Changes

All of it is in `packages/evals`: cases, two scripted answers, checks, tests and harness. No product package changes. The spec delta lists every case, value, rule and lint.

- **The false fact.** `shop-customer-order-totals` groups by customer id and shows the name.
- **Unfair cases.** Each one accepts every reasonable reading through `any_of`. The values were recomputed on 2026-11-23 from the loaded seeds. A reading that leaves rows out by value states it in an assumption that matches a pattern.
- **A new parameter.** `result_values` gains `anyColumnOrder`.
- **Loose cases.** Each one gains the checks that fail the wrong answer the audit found passing. `hd-tickets-by-channel` now requires `count_distinct` of `ticket_no`, as `SIGNAL_RULES` says when the identifier lists duplicates.
- **Two scripted answers change:** `shop-customer-order-totals` and `hd-tickets-by-channel`. The hash guards record their new hashes.
- **Guard (a), known answers.** `scripted/<id>.alternatives.json` holds answers that must pass and `scripted/<id>.wrong.json` answers that must fail. Both run in execute mode for every dataset, and every top-level `any_of` alternative must be taken.
- **Guard (b), independent SQL.** `cases/<id>.sql` holds one hand-written statement per result check, run against the seed.
- **Guard (c), the cited rule.** A case that accepts a question or a message carries `rule: { quote, names?, absent?, gap? }`. The guard checks three things:
  - the quote is in the prompt;
  - the names exist in the schema;
  - the absent words name nothing in it.

  `gap: true` marks a citation of a known prompt gap.
- **Guard (d), five lints:** `filter-value`, `no-failed`, `null-group`, `category-word` and `join-depth`. An allowlist in the lint test silences a lint for a case, with a reason; there are three entries.
- **A test seam.** The guards are exported functions: `lintCases`, `checkRules`, `checkKnownAnswers` and `checkExpectedSql`. The tester plants faults in copies of the files through them.
- **A billed baseline** for the lead: Haiku, Sonnet and Opus, the full set, 5 repeats, about 15 USD.

## Owner decision

**`shop-customer-order-totals` grouped by name alone.** The spec makes it fail, because it merges two customers. The prompt never tells the model that `customers.name` repeats:

- the signals (`unique`, `duplicates`) are introspected for identifier columns only;
- the `JOIN_RULES` example says to "group by a column of the 'one' side", and the name is such a column.

The options:

- **A. It fails** (this spec). The case measures the trap the seed plants, and the prompt gap goes to "Not in this change" for its own fix.
- **B. It passes too, as a third alternative** (60 rows by name, or 59 without the empty group), until the prompt tells the model about repeated names. Then the alternative is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-harness`, ten ADDED requirements, which extend the existing ones:
  - "Customer totals count each customer once";
  - "Result rows in any column order";
  - "Two scripted files change";
  - "Cases accept each reasonable reading";
  - "Loose cases are tightened";
  - "Known answers of a case";
  - "Expected values from hand-written SQL";
  - "A cited rule for every question";
  - "Lints of the cases";
  - "Guard functions".

The requirements that change cases replace, for the cases they name, one rule that appears in "Cases for table selection", "Cases for mixed quantities and things the schema does not record", "Three schema tiers" and "Cases on a real schema": that existing cases and scripted files do not change and that no check is loosened. "Two cases accept what the prompt allows" set the precedent. "Cases", "Checks" and "Scripted answers" are each far over 500 characters, so they are extended, not modified.

## Not in this change

Prompt-contract gaps. Each needs its own change to `packages/model` and a measurement. The cases that cite them carry `gap: true`:

- **The depth limit.** `JOIN_RULES` says "at most 4" joins but never states `MAX_JOIN_DEPTH` (3). Until it does, `aw-units-by-category-too-deep` keeps accepting `failed`, under an allowlist entry.
- **Two readings in `generate`.** prompt.ts:188 says both "cannot be given without a choice from the user", so ask, and "otherwise do not ask". `aw-orders-by-status-ambiguous`, `shop-orders-by-city-ambiguous` and `aw-units-by-category-too-deep` accept a question on the first sentence.
- **The chat rule for a missing column.** prompt.ts:239 says a missing column "is a question, never words". Decide-rule (3) allows words for "a kind of data with no candidates at all". `chat-missing-column-no-candidate` keeps accepting both.
- **The chat refuse line.** The words line where questions are allowed (prompt.ts:243) does not cover "the app cannot do this" (`chat-refuse-capability`).
- **Repeated names.** The prompt does not say that a name column repeats (Owner decision above).

- **Wrong answers that fail for an unintended reason (follow-up).** A known wrong answer may fail on a check other than the one it is meant to test; the guard only requires that it fails.

The `options_among` values of `infra-average-value-per-host`, `chat-average-value-asks` and `chat-join-add-widget` are widened because the billed Haiku run 5 of prompt-diet refused reasonable options ("All three, shown separately per host", "Order amount (orders)").

- **Provider errors counted as failures.** A run that ends only in `provider_timeout` or another `provider_*` issue is reported as `failed`, as "Eval runner" says (a provider failure makes the `status` check fail and the run does not throw). Reporting such runs as `error` and leaving them out of the pass rate conflicts with that text and needs the owner's decision (Haiku `crm-leads-per-week`, 4/5, baseline on 4002806c).
- **The grouping gap.** `shop-customer-order-totals` grouped by name (Haiku 2/5, Opus 1/5), and the assumption "orders without a customer are not listed" is false because the joins are LEFT; both go to a new prompt change.

Left as they are, by judgement:

- **Nits the audit marked optional:**
  - `aw-revenue-by-territory`: `salesterritory.salesytd` and the `customer.territoryid` path;
  - `aw-top-vendors-by-spend`: rejected purchase orders, whose codes are unlabelled;
  - the older crm cases that accept only `eq` `won`. The two new won filters accept `in ["won"]` too.
- **`hd-the-urgent-ones` with one spelling.** The owner decided this in "Two cases accept what the prompt allows".
- **Scripted answers that contradict the contract.** These are `ent-fallback-timeout` and seven `hd` answers. No check depends on them, and the hash guard pins them.
- **A question for `shop-revenue-by-region`**, and a row with both market and country. The first is not asked for by the prompt; the second fails.
- **A 20-row cut of `shop-segment-category-matrix`.** It hides groups.
- **The lints `excluded-values` and `one-value-dimension`.** They were dropped as not worth their code; neither found anything today.
- **A warning for future cases.** The filler tables of the generated `erp` and `enterprise` seeds have generic `status` and `priority_level` columns with no category values. A future "X by status" case there would repeat the orders-by-status trap.

## Impact

- `packages/evals`:
  - 47 case files with changed checks, and 11 that only gain `rule`;
  - two scripted files;
  - new `scripted/*.alternatives.json`, `scripted/*.wrong.json` and `cases/*.sql`;
  - `src/checks.ts`, `src/cases.ts` and a new guards module exported from `src/index.ts`;
  - offline tests and the two integration suites.
- The simple-tier hash guards record the changed files.
- Earlier reports are not comparable case by case for the touched cases. The lead's baseline in `docs/eval-runs/eval-case-fairness/` is the new reference.
