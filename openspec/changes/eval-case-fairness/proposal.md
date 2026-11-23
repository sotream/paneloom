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

## What Changes

All of it is in `packages/evals`: cases, scripted answers, checks, tests and harness. No product package changes.

- **The false fact.** `shop-customer-order-totals` counts each customer by `customers.id` and shows the name. Its scripted answer is the one scripted file that changes. The simple-tier hash guards record its new hash.
- **Unfair cases** (design "Unfair cases"). Each listed case accepts every reasonable correct reading through `any_of`. The expected values were recomputed on 2026-11-23 from the loaded seeds. A reading that leaves rows out by value (an outlier, a status) must also state an assumption.
- **A new parameter.** `result_values` gains `anyColumnOrder`, so two dimensions in swapped order are not a wrong answer.
- **Loose cases** (design "Loose cases"). Each listed case gains the checks that fail the wrong answer the audit found passing.
- **Guard (a), known answers.**
  - `scripted/<id>.alternatives.json` holds correct answers that must pass, in execute mode against the loaded seed, for every dataset.
  - `scripted/<id>.wrong.json` holds wrong answers that must fail.
  - Every alternative of a top-level `any_of` must be taken by some known answer.
- **Guard (b), independent SQL.** `cases/<id>.sql` holds one hand-written statement per `result_values` and `result_scalar` check. The integration tests run it against the seed and compare its result with the expected values.
- **Guard (c), the cited rule.** A case that accepts a question or a chat message names its prompt rule in `rule`. An offline test checks two things:
  - that the rule's sentence is in the prompt the case gets;
  - the part that can be checked against the static schema (design "Rules").
- **Guard (d), lints.** An offline test runs seven lints over every case:
  - `filter_on` carries `op` and `value`;
  - no case accepts `failed` unless it is `offlineOnly`;
  - an empty group needs a variant without it;
  - a measure on a column with negative or zero values needs a variant that leaves them out;
  - a dimension on a column with one value is flagged;
  - a prompt word that equals a category value must be checked;
  - a required join must be within `MAX_JOIN_DEPTH`.

  A case can silence a lint by giving a reason in `lintOk`. A reason that silences nothing fails the test.
- **A billed baseline** for the lead: Haiku, Sonnet and Opus, the full set, 5 repeats, about 15 USD.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-harness`, nine ADDED requirements. Each one extends existing requirements and does not rewrite them:
  - "Customer totals count each customer once";
  - "Result rows in any column order";
  - "Cases accept each reasonable reading";
  - "Loose cases are tightened";
  - "Known answers of a case";
  - "Expected values from hand-written SQL";
  - "A cited rule for every question";
  - "Lints of the checks";
  - "Lints against the schema".

  "Cases accept each reasonable reading" and "Loose cases are tightened" replace one rule for the cases they name. That rule appears in "Cases for table selection", "Cases for mixed quantities and things the schema does not record", "Three schema tiers" and "Cases on a real schema", and says that existing cases and scripted files do not change and that no check is loosened. "Two cases accept what the prompt allows" set the precedent for this.

The living requirements "Cases", "Checks" and "Scripted answers" are each well over 500 characters, so they are extended, not modified. The case table of "Cases" keeps its historical checks for the 13 first cases. Where a case listed there changes, the new requirement says so.

## Not in this change

Prompt-contract issues. Each needs its own change to `packages/model` and a measurement:

- **The depth limit.** `JOIN_RULES` says "at most 4" joins but never states the depth limit of 3 (`MAX_JOIN_DEPTH`). The model learns it only from the repair message.
- **The chat rule for a missing column.** Two lines disagree for a name with no candidate at all (`chat-missing-column-no-candidate`):
  - prompt.ts:239 says a missing column "is a question, never words";
  - decide-rule (3) allows words for "a kind of data with no candidates at all".

  The case keeps accepting both. Only its options are narrowed.
- **The chat refuse line.** The words line where questions are allowed (prompt.ts:243) does not cover "the app cannot do this" (`chat-refuse-capability`).
- **Two readings in `generate`.** prompt.ts:188 says both "if the answer cannot be given without a choice from the user, reply with a clarification" and "otherwise do not ask". Three cases accept a question on the first sentence: `aw-orders-by-status-ambiguous`, `shop-orders-by-city-ambiguous` and `aw-units-by-category-too-deep`. The audit found this for the first one. This change keeps their question branches and records the conflict.

Left as they are, by judgement:

- **Weak readings and nits the audit marked optional:**
  - `aw-revenue-by-territory`: `salesterritory.salesytd` and the `customer.territoryid` path;
  - `aw-top-vendors-by-spend`: rejected purchase orders, whose status codes are unlabelled;
  - the crm cases that accept only `eq` and not `in ["won"]`.
- **`hd-the-urgent-ones` accepting one spelling of "urgent".** The owner decided this in "Two cases accept what the prompt allows".
- **Scripted answers that contradict the contract.** These are `ent-fallback-timeout` and seven `hd` answers. No check depends on them, and the simple-tier hash guard pins the `hd` files.
- **A question for `shop-revenue-by-region`** (market or country). The generate prompt says not to ask when a measure is answerable.
- **A 20-row cut of `shop-segment-category-matrix`.** It hides groups, so it is still a wrong answer.
- **A warning for future cases.** The filler tables of the generated `erp` and `enterprise` seeds have generic `status` and `priority_level` columns with no category values. A future "X by status" case there would repeat the orders-by-status trap. The one-value and category-word lints catch part of it.
- **A token match from each question option to the schema** (audit guard 2). The new `options_among` checks and the `rule` readings cover the cases that need it.

## Impact

- `packages/evals`:
  - 59 case files: 47 with changed checks and 12 that only gain `rule` or `lintOk` (design lists each);
  - one scripted file;
  - new `scripted/*.alternatives.json`, `scripted/*.wrong.json` and `cases/*.sql`;
  - `src/checks.ts` (`anyColumnOrder`), `src/cases.ts` (`rule`, `lintOk`, the new parameter);
  - new offline tests, and the two integration suites.
- The hash guards of the simple tier (`simple-tier-guard.test.ts`, `tester-table-selection.test.ts`) record the changed files.
- Pass rates of earlier reports are not comparable case by case for the cases this change touches. The lead's baseline in `docs/eval-runs/eval-case-fairness/` is the new reference.
