# Design: fair eval cases

The spec delta is the normative text: the case lists, the rules, the lints and the allowlist. This document gives the context and the reasons for the choices.

## Context

- **The audit.** An Opus subagent audited all 118 cases of `feat/real-schema-adventureworks` on 2026-11-23. Its report is the source of the case list. Opus then reviewed this change, and the review's changes are folded in.
- **The numbers.** The lead recomputed every value in the spec on 2026-11-23 with hand-written SQL:
  - the six SQL seeds were loaded into a throwaway `postgres:18-alpine` (the pinned image), each into `eval_<dataset>`;
  - AdventureWorks was loaded through `scripts/adventureworks.mjs` from the pinned cache.
- **Two hash guards:**
  - The simple tier pins its 89 scripted files by hash (`simple-tier-guard.test.ts`, `tester-table-selection.test.ts`). Two of them change, and the spec says why.
  - `tester-table-selection.test.ts` pins the old case files with an exception list, `CHANGED_CASES`. Every case file this change edits goes into that list.

## Decisions

### 1. Files

- **Known answers.** `scripted/<id>.alternatives.json` and `scripted/<id>.wrong.json` are arrays of `{ "what": <one line>, "responses": [...] }`. `responses` has the shape of `scripted/<id>.json`: for a tier that selects, the selection answer comes first.
  - An alternative must make the case `passed` in execute mode, with no skipped check.
  - A wrong answer must make the case `failed`.
  - The schema-name guard reads the alternatives, but not the wrong answers, which may name a missing column on purpose.
- **Coverage of `any_of`.** For each top-level `any_of` and each of its alternatives, the guard runs the known answers on a copy of the case whose `any_of` holds only that alternative. At least one known answer must pass.
- **Moved into the files.** The in-code alternatives of `adventureworks.aw.test.ts` and the view paths of `execute.integration.test.ts` become file entries, and the code lists are removed.
- **SQL.**
  - Each `cases/<id>.sql` statement runs in a `READ ONLY` transaction, with `search_path` set to `eval_<dataset>`.
  - A statement for a `BarChart` with `top` returns the bars that are shown.
  - `test:integration` runs the SQL of every dataset except `adventureworks`. `test:aw` runs the SQL of `adventureworks`.

### 2. `anyColumnOrder`

It is the smallest change that accepts three things:

- swapped dimensions (segment and category);
- the order of two measures (total and deal count);
- id and name in either order.

Its risk is a row whose cells are equal but sit in other columns. None of these seeds has two columns of one row that could swap such values.

### 3. The rule of a question

`rule: { quote, names?, absent?, gap? }` needs no list of rule ids. The guard checks three things:

- the quote is in the prompt the case gets;
- the names exist in the schema;
- the absent words name nothing in it.

This catches what the audit found. "Work orders" relied on `workorder.status`, which does not exist, and a question case had no backing sentence in the prompt.

`gap: true` marks a citation of a sentence that is known to be ambiguous or not to cover the case. The proposal lists each one under "Not in this change", so a passing guard is not read as proof that the prompt requires the question.

### 4. Lints

There are five lints, kept simple on purpose. A prototype run by the lead on the branch found:

- the audit's loose cases: two `filter-value`, twelve `no-failed`, six `null-group`;
- `category-word` on `shop-eu-revenue-filter`, `erp-chat-add-work-orders` and `ent-web-orders-per-month`;
- two cases the audit missed, `crm-direction-won-amount` and `hd-direction-open-tickets`;
- two words that are not readings, which go to the allowlist.

`join-depth` found nothing. It is kept because it is a short breadth-first search, it uses the catalog constant, and it guards against a case that no answer can pass.

The allowlist is a constant in the lint test, not a field of the case files, so silencing a lint is visible in one place.

### 5. An excluded value is said with words

An alternative that leaves rows out by their value checks `assumptions_include` with a pattern for the words a model would use. `assumptions_present` is not enough: any assumption would pass it. An alternative that leaves out only the empty group needs no assumption, as the AdventureWorks cases already decided.

### 6. `hd-tickets-by-channel`

`SIGNAL_RULES` tells the model to count a table's things by their identifier, `count_distinct`, when the identifier lists `duplicates`, and `tickets.ticket_no` lists `duplicates`. So the only answer the prompt allows is 111, 166, 57 and 57, with an assumption. The scripted answer, which counts rows, changes with it.

### 7. `aw-units-by-category-too-deep` keeps `failed`

The prompt does not state `MAX_JOIN_DEPTH` (3). `JOIN_RULES` says "at most 4" joins, so a model that builds the four-hop join and fails on the validator followed the prompt. The case keeps `failed`, under an allowlist entry. tasks.md has a task to remove that entry once `JOIN_RULES` states the limit.

## Risks

- **Pass rates move both ways.** Some readings now pass. Some loose cases are tightened, and `failed` no longer passes the unanswerable cases. The baseline of tasks section 4 is the new reference.
- **The quotes tie the evals to prompt wording.** That is intended: a prompt change that drops a sentence must look at the cases that cite it.
