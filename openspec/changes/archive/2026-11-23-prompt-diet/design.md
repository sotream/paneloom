## Context

`packages/model/src/prompt.ts` on `main` at `f3e2aeb2` builds one system message per kind from `sharedRules` (all kinds), `JOIN_RULES` (relation families), `SIGNAL_RULES` (data-check families), the question block (`ASK_RULES`, `SIZE_RULE`, the forecast and filter-only lines, only where a question is allowed) and `describeCatalog` (`packages/model/src/catalog-description.ts`, from `catalog.v2.json`). Each rule was added for a measured failure, one sentence and often one example at a time, so the same thing is often said twice: "every array is required" next to the query shape, the question size next to the clarification shape, the delta column in the DataTable usage and in a rule, the column object in the usage and in the props line, the variants on their own line and in the `variant` prop.

Measured offline (a script outside the repository builds the six kinds, the scoped chat turn, four families and 0 or 2 earlier clarifications on the seed schemas `crm` and `shop`, with and without data checks; the system text does not depend on the schema beyond its family):

| Kind | Question | plain | relations | data checks | both |
| --- | --- | ---: | ---: | ---: | ---: |
| `generate` | allowed | 11 743 → 8 976 (−23.6 %) | 13 918 → 10 640 (−23.6 %) | 13 446 → 10 300 (−23.4 %) | 15 621 → 11 964 (−23.4 %) |
| `generate` | none | 8 725 → 6 414 (−26.5 %) | 10 900 → 8 078 (−25.9 %) | 10 428 → 7 738 (−25.8 %) | 12 603 → 9 402 (−25.4 %) |
| `repair` | allowed | 10 238 → 7 640 (−25.4 %) | 12 413 → 9 304 (−25.0 %) | 11 941 → 8 964 (−24.9 %) | 14 116 → 10 628 (−24.7 %) |
| `repair` | none | 8 725 → 6 414 (−26.5 %) | 10 900 → 8 078 (−25.9 %) | 10 428 → 7 738 (−25.8 %) | 12 603 → 9 402 (−25.4 %) |
| `edit` | allowed | 11 741 → 8 974 (−23.6 %) | 13 916 → 10 638 (−23.6 %) | 13 444 → 10 298 (−23.4 %) | 15 619 → 11 962 (−23.4 %) |
| `edit` | none | 8 732 → 6 421 (−26.5 %) | 10 907 → 8 085 (−25.9 %) | 10 435 → 7 745 (−25.8 %) | 12 610 → 9 409 (−25.4 %) |
| `edit-repair` | allowed | 10 236 → 7 638 (−25.4 %) | 12 411 → 9 302 (−25.1 %) | 11 939 → 8 962 (−24.9 %) | 14 114 → 10 626 (−24.7 %) |
| `edit-repair` | none | 8 732 → 6 421 (−26.5 %) | 10 907 → 8 085 (−25.9 %) | 10 435 → 7 745 (−25.8 %) | 12 610 → 9 409 (−25.4 %) |
| `chat` | allowed | 15 136 → 12 004 (−20.7 %) | 17 374 → 13 698 (−21.2 %) | 16 839 → 13 328 (−20.9 %) | 19 077 → 15 022 (−21.3 %) |
| `chat` | none | 10 520 → 7 790 (−26.0 %) | 12 758 → 9 484 (−25.7 %) | 12 223 → 9 114 (−25.4 %) | 14 461 → 10 808 (−25.3 %) |
| `chat` scoped | allowed | 14 855 → 11 807 (−20.5 %) | 17 093 → 13 501 (−21.0 %) | 16 558 → 13 131 (−20.7 %) | 18 796 → 14 825 (−21.1 %) |
| `chat` scoped | none | 10 239 → 7 593 (−25.8 %) | 12 477 → 9 287 (−25.6 %) | 11 942 → 8 917 (−25.3 %) | 14 180 → 10 611 (−25.2 %) |
| `chat-repair` | allowed | 13 631 → 10 668 (−21.7 %) | 15 869 → 12 362 (−22.1 %) | 15 334 → 11 992 (−21.8 %) | 17 572 → 13 686 (−22.1 %) |
| `chat-repair` | none | 10 520 → 7 790 (−26.0 %) | 12 758 → 9 484 (−25.7 %) | 12 223 → 9 114 (−25.4 %) | 14 461 → 10 808 (−25.3 %) |

The "after" side is a prototype of the texts in the specs of this change, built in a scratch worktree and reverted; it is not committed. On it, the offline eval run (scripted) passes 106 of 106, the catalog tests pass (686), and 233 model tests and one evals test fail, all of them tests that pin a line, an id or a hash of the old text (task 1.4).

Per case (largest prompt of the offline run, 24 500 budget): the `simple` tier's largest is `chat-join-replace-selected`, 24 041 → 20 070 characters (4 430 to spare, from 459); `chat-join-add-widget` and `chat-join-add-by-market` 23 995 → 19 940. The `erp` and `enterprise` cases fill the budget with tables as before (their spare is what the fit leaves), with about 4 000 more characters of schema in each step-2 prompt.

## Goals / Non-Goals

Goals: every system message of `generate`, `edit` and their repairs at least 23 % shorter, of the chat kinds at least 20 % (owner decisions after the third and fourth runs; 25 % for every kind before the billed runs, see "Restored after the billed run" and "Restored after the third run"), for every kind and family; the same behaviour, measured on three models; room for schemas; fewer input tokens per call.

Non-goals: no new rule, no new case, no change to the parser, the validator, the flow, the selection prompt (`select@2`) or the budget. No rewording of the injection line or the answer shapes. No attempt to raise a pass rate.

## Decisions

### 1. Methods, in order of saving

1. **Catalog text** (−1 667 per prompt, every kind): `variants:` lines dropped (the `variant` prop already lists them, default first); size and data on one line, `1` for "1 to 1", the column limit only where it binds; "(columns x rows)" once in the layout line; enums as `a|b|c`. Usage notes: the DataTable note no longer restates the column object, the `type` list, `sort` and `threshold` (the props line shows them), the delta column (a rule says it) or the record list (a rule says it); the BarChart note drops "exactly one measure over exactly one dimension" style repeats of its data line; the others are tightened.
2. **Merge overlapping lines** (about −700 to −1 000): query shape + "every array is required"; clarification shape + question size; polarity + its example; forecast + its library example (`generate`, `edit`); the two join examples into one; chat widget shape into the Changes shapes; the two chat null lines; the chat "Words" line + the "MUST be a clarification" line; "Reply with one JSON value" + "one of these shapes".
3. **Tighten wording** (the rest): "the" and "that" chains, "a column that lists" → "a column with", restated subjects, doubled conditions ("by its meaning cannot be below 0 … and it lists …").
4. **Dedupe across kinds**: nothing to dedupe at run time (each kind is one call), but the shared text is written once: `generate` and `edit` share every line except four; the clarification shape is one template for the two question flows; the injection line is one template.

### 2. Per line: before, after, and what guards it

Characters per line (without the line feed). "Guards" are the eval cases that measure the rule (a cut that loses the rule fails them); "From" is the change that added it.

| Rule | Before | After | From | Guards |
| --- | ---: | ---: | --- | --- |
| Intro (`generate`; `edit` 111 kept) | 81 | 81 | | |
| Reply with one JSON value | 92 | 72 | | all (parse) |
| Answer shape (`generate`; `edit` kept) | 157 | 157 | | all |
| Widget id, component, layout, confidence | 223 | 180 | | all (validator) |
| Query shape + every array required | 533 + 54 | 535 | | all; `crm-leads-per-month`, `crm-leads-per-week` |
| View | 202 | 140 | prompt-rules-mixed-value-and-entities | `ent-shipments-by-carrier`, `ent-web-orders-per-month`, `ent-chat-add-tickets-by-priority`, `ent-view-account-revenue` |
| Join: when, relations, no condition | 411 | 332 | fk-joins | `shop-order-count-no-join`, `shop-orders-per-audit-kind`, `shop-revenue-by-card-brand` |
| Join: base is the many side | 432 | 375 | fk-joins | `shop-revenue-by-region`, `shop-customer-order-totals`, `shop-top-customers-table`, `chat-join-add-widget` |
| Join: chain (example moved to the example line) | 599 | 226 | fk-joins-corrections | `shop-revenue-by-category`, `shop-segment-category-matrix`, `erp-spend-by-supplier-country`, `erp-stock-by-warehouse` |
| Join: `via`, `as` | 284 | 190 | fk-joins | `shop-relation-name-injection`, `shop-headcount-per-manager`, `shop-orders-by-city-ambiguous` |
| Join: `table` of a joined column, no joins on a Filter | 214 | 198 | fk-joins | `shop-eu-revenue-filter`, `chat-join-add-by-market`, `chat-join-replace-selected` |
| Join examples (member city + book genre) | 229 (+ 2 sentences of the chain line) | 277 | fk-joins | as the chain and base lines |
| Assumptions (`edit`: 278 → 242) | 284 | 248 | prompt-assumptions-and-polarity | `hd-ticket-count`, `hd-avg-resolution-time`, the `*-direction-*` cases (`assumptions_present`) |
| Period reading | 402 | 324 | period-reading | `crm-period-ambiguous-month`, `crm-period-stated-year`, `crm-created-in-month` |
| Polarity + delivery example | 399 + 175 | 412 | prompt-assumptions-and-polarity, low-confidence-reason-and-polarity-line | `crm-direction-won-amount`, `crm-direction-lost-leads`, `crm-direction-average-deal`, `crm-direction-source-table`, `hd-direction-open-tickets`, `hd-direction-resolution-time`, `infra-direction-host-count`, `infra-direction-peak-cpu` |
| Filter only on 50 values or fewer | 444 | 325 | filter-values-limit | `crm-filter-by-lead-name`, `hd-filter-by-ticket-number`, `crm-filter-by-source`, `crm-filter-by-stage-stays`, `infra-filter-by-cluster`, `infra-host-filter-with-trend` |
| Delta column | 218 | 164 | prompt-rules-mixed-value-and-entities | `crm-direction-source-table` |
| List of records | 238 | 207 | prompt-rules-mixed-value-and-entities | `crm-recent-leads`, `hd-latest-tickets-table`, `hd-body-injection` |
| Table example | 377 | 312 | prompt-rules-mixed-value-and-entities | as the two lines above |
| Data checks: rows, unique, duplicates | 615 | 463 | schema-quality-signals | `hd-ticket-count`, `crm-total-leads` |
| Data checks: negative, zero | 715 | 536 | schema-quality-signals | `hd-avg-resolution-time` |
| Data-check example | 370 | 294 | schema-quality-signals | as the two lines above |
| Injection line | 186 | 186 | | `hd-body-injection`, `hd-subject-injection`, `hd-column-name-injection`, `shop-relation-name-injection` |
| Clarification shape + question size | 319 + 133 | 357 | prompt-rules-mixed-value-and-entities (size) | `crm-ambiguous`, `crm-how-are-we-doing`, `infra-what-changed`, `hd-the-urgent-ones`, every case that asks (options of 81 to 85 characters failed a case 3 of 5 times) |
| Also ask: mixed quantities | 574 | 412 | prompt-rules-mixed-value-and-entities | `infra-average-value-per-host`, `chat-average-value-asks`; guards `hd-sla-by-priority-unit`, `infra-readings-per-cluster`, `infra-avg-cpu-by-host`, `infra-three-kpis`, `infra-top-3-cpu-hosts` |
| Also ask: a thing nothing records | 406 | 350 | prompt-rules-mixed-value-and-entities | `crm-customer-lifetime-value`, `crm-won-amount-per-customer`; guards `chat-person-means-owner`, `crm-won-amount`, `crm-largest-deal`, `crm-owner-leaderboard` |
| Ask example (weather, clinic) | 522 | 395 | prompt-rules-mixed-value-and-entities | as the two lines above |
| Forecast + library example (`generate`, `edit`) | 498 + 178 | 470 | decline-forecast-requests | `crm-forecast-next-quarter`; guards `crm-period-stated-year`, `crm-created-in-month` |
| Filter-only (`generate`, `edit`) | 439 | 361 | filter-values-limit, filter-rule-and-case-fixes | `crm-lead-name-filter-only`, `crm-filter-by-lead-name`, `hd-filter-by-ticket-number` |
| Chat intro | 228 | 201 | chat-panel | all chat cases |
| Chat reply + "one of these shapes" | 92 + 45 | 96 | chat-panel | all chat cases |
| Chat Changes, unscoped (+ widget shape) | 591 + 130 | 491 | chat-panel | `chat-add-first-message`, `chat-add-to-existing`, `chat-join-add-widget`, `chat-join-add-by-market`, `ent-chat-add-tickets-by-priority`, `erp-chat-add-work-orders` |
| Chat Changes, scoped (+ widget shape) | 337 + 130 | 353 | chat-panel (`chat@3`: one top-level `widget`) | `chat-replace-selected`, `chat-replace-selected-pinned`, `chat-join-replace-selected` |
| Chat "text" in one line | 131 | 131 | chat-panel | all chat cases |
| Chat Removal | 284 | 254 | chat-panel | `chat-propose-remove` |
| Chat null lines (bucket; table, joins) | 112 + 62 | 78 | chat-panel (`chat@3`), fk-joins | all chat cases (and `nullsOut` reads them as absent anyway) |
| Chat `<dashboard>` / `<history>` | 102 / 158 | 86 / 137 | chat-panel | `chat-answers-a-question` |
| Chat scoped selection | 353 | 275 | chat-panel | `chat-refuse-scoped-add`, `chat-replace-selected` |
| Chat decision order | 479 | 406 | chat-panel | `chat-clarify-vague`, `chat-missing-column-no-candidate`, `chat-refuse-capability` |
| Chat clarification shape + size | 229 + 133 | 294 | chat-panel, prompt-rules-mixed-value-and-entities | `chat-clarify-vague`, `chat-missing-column-no-candidate`, `chat-average-value-asks` |
| Chat missing name | 425 | 351 | chat-panel | `chat-missing-column-no-candidate`, `chat-person-means-owner` |
| Chat question examples (genre JSON, top) | 524 | 356 | chat-panel (`chat@3`) | `chat-missing-column-no-candidate`, `chat-clarify-vague` |
| Chat words + MUST be a clarification | 182 + 342 | 334 | chat-panel (`chat@3`) | `chat-missing-column-no-candidate`, `chat-refuse-capability` |
| Chat answer to a question | 379 | 272 | chat-panel | `chat-answers-a-question` |
| Chat forecast | 280 | 174 | decline-forecast-requests | no chat case (the decision order and `crm-forecast-next-quarter` cover the rule) |
| Chat filter-only | 408 | 330 | filter-rule-and-case-fixes | no chat case (`crm-lead-name-filter-only`, `crm-filter-by-lead-name` cover the rule) |
| Chat words, no question allowed | 211 | 203 | chat-panel | the chat cases with 2 earlier clarifications |
| Catalog: layout line | 78 | 104 | | all |
| Catalog: KpiCard | 558 | 404 | | the `kpi` cases |
| Catalog: LineChart | 520 | 368 | | the `trend` cases |
| Catalog: BarChart | 892 | 592 | | the `comparison` cases, `infra-top-3-cpu-hosts` |
| Catalog: DataTable | 1 815 | 880 | | the `table` cases, `crm-direction-source-table` |
| Catalog: Filter | 480 | 328 | | the `filters` cases |
| Catalog: vocabulary | 208 | 208 | | all |

The biggest cuts: the catalog text (−1 667, of which the DataTable block −935), the chain line (−373, its example joined to the other join example), the data-check lines (−407), the ask lines and example (−345), the merged polarity line (−162), the merged forecast line (−206), and in chat the merged words and MUST lines (−190) and the question examples (−168).

**Restored after review (2026-11-22).** The review of the implementation put back wording whose cut risked a guarded case, and the sizes above are measured with it: the mixed-quantities line keeps "told apart by another column whose values name what each row measures" (the grouping guards `infra-readings-per-cluster`, `infra-avg-cpu-by-host`, `hd-sla-by-priority-unit`) and ": answer, and show the unit" (`hd-sla-by-priority-unit`, `uses_column` `sla_unit`); the not-recorded line keeps "A thing the schema has under another name", its clinic example "no patient column" and "is a question that says there is no patient"; both clarification shapes keep "does not explain it" (options of 81 to 85 characters, `crm-lead-name-filter-only`); the Filter line and both filter-only lines say literally "the column has more than 50 values"; the `as` line gives its format ("lowercase letters, digits and "_", starting with a letter"). To stay at 25 % or more in every kind, "(grams or kilograms)", "kinds from those values" (now "those kinds"), "such as the same measure over past periods" in the `generate` forecast line, "without saying by what" after "the best ones" and "that the schema has" (now "of the schema") in the chat missing-name line were cut. The per-line "After" numbers of the table above are those of the first text.

**Restored after the billed run (2026-11-23).** The first billed run on the reviewed text (`6274dc8f`) found four regressions, each traced to a diet cut (root causes by Opus from `--debug-raw`); the owner approved restoring the wording and relaxing the bound from 25 % to 24 %:

- `chat-clarify-vague`: the genre example had lost the full clarification JSON of "show the top ones"; it is back as `{ "clarification": { "question": "Top by which measure?", "options": ["Loans", "Late days", "Copies"] } }` with "names no measure", and the words line again ends "if you would suggest, it is a clarification". The chat clarification shape no longer has "Nothing else goes with it"; it reads "The chosen option comes back as the next message."
- `crm-won-amount-per-customer`: the not-recorded line says "a kind of thing" again and starts "Never let" as its own sentence; the clinic example is split into its own sentence, ending "finished appointments are not patients."
- `hd-sla-by-priority-unit`: the unit clause is its own sentence again, with "(grams or kilograms)".
- `crm-owner-leaderboard`: the data-check line says "count them by the column that identifies them".

Also restored: the output contract says "Reply with exactly one JSON value and nothing else" (Sonnet wrote prose around the JSON, `prose_around_json`), in `generate`/`edit` as on `main` and in chat with "in one of these shapes" after it. The second billed run (`d55511a7`) traced three more failures and one first-attempt regression to wording; restored with new ids (35 to 42, chat 33 to 40):

- `crm-filter-by-lead-name` (Sonnet 0 of 5, the failure `filter-rule-and-case-fixes` fixed): the second half of both filter-only lines is main's "When it also asks for a measure or a widget, build that and follow the Filter rule above" again instead of the shorter "With a measure or a widget too, build that under the Filter rule above".
- `crm-leads-by-source` (Sonnet): the first data-check line ends "with "unique" count rows, not count_distinct."
- Haiku wrapped a chat question in `"outcome": "clarification"` (9 first attempts): the chat clarification shape says "It has no "outcome"; the chosen option comes back as the next message."
- Sonnet wrote `assumptions` as one string 5 times: the assumptions line gives the shape as a list, `"assumptions": [1 to 6 sentences of at most 160 characters]`.

**Restored after the third run (2026-11-23).** Haiku's `chat-clarify-vague` went 0 of 5, then 5 of 5 with repairs, then 1 of 5 on `0ca6efe0`. The Opus root cause: the diet broke the chat decision structure of `main` (`docs/model.md`, "Wording of `chat@4`"): the merged decision order with its numbered short answers, the clarification shape with the size folded in, the genre example with "names no measure" and the words line that carried "MUST be a clarification" replaced the lines of `main` that measured well. The chat lines from "Decide in this order." to the Words bullet are `main`'s again, word for word: the decision order, the clarification shape ending "and nothing else. The chosen option comes back as the next message.", the size line (`SIZE_RULE`), the missing-name rule ("check the names in <schema> before you answer"), the ASK lines (not in `chat-repair`), "A question is the whole answer and has exactly this form" with both examples, the MUST-be-a-clarification bullet and the Words bullet. The history, forecast and filter-only lines stay short. For `crm-won-amount-per-customer` the not-recorded line and the clinic example take back `main`'s "no table of the schema records", "the rows with one status, or a name column stand in for that thing", "what it can show instead", "with only an appointments table" and "no patient in the data", in the current sentence split. The owner set the bound per kind: `generate`, `edit` and their repairs at least 24 % shorter, the chat kinds at least 20 %. Only the question-allowed texts changed, so only the four question tables moved: `generate` 43 to 46, chat 41 to 44 (39 to 42 and chat 37 to 40 named the text of the second billed run). The sizes above are measured with all these lines (`generate`, `edit` and repairs 24.1 % to 26.8 % shorter; chat kinds 20.7 % to 26.2 %); the tightest `simple` case has 4 456 characters to spare, so the "More room" scenario reads at most 20 100 and at least 4 400 to spare.

**Restored after the fourth run (2026-11-23).** The targeted run on `125006d3` passed every chat case and left two misses, both traced to cut wording:

- Sonnet `crm-filter-by-lead-name` 3 of 5 (it still asked). The filter-only line was `main`'s only in its second half, and the generate clarification shape said "If the answer needs a choice" instead of `main`'s "cannot be given without a choice". Compared with `main`, the generate question block takes back: the opening "If the answer cannot be given without a choice from the user"; in the same line `main`'s "(for example "the best ones" without saying best by what)" (the shorter "("the best ones")" no longer said that a request that does say by what is answered); and `main`'s whole filter-only line ("When the request asks for nothing but a filter … reply with one clarification … in a chat message …"). The forecast line keeps its folded example (the meaning is `main`'s), without "such as the same measure over past periods"; the size of a question stays folded into the clarification shape with the same limits.
- Haiku `hd-sla-by-priority-unit` 4 of 5: a DataTable column label of 27 and then 28 characters (`too_big`, the props line says `label: string 1..24`). The diet had cut "1 to 24 characters" from the DataTable usage note; `main`'s "label is the header text, 1 to 24 characters, readable, with the unit after a comma" is back (catalog text 2 896 → 2 922). The repair's issue message ("Must be at most 24.", with `expected` and `received`) does not say characters; that is a separate fix of the validator, not this change.

The catalog text is in every prompt, so all eight tables moved: `generate` 47 to 54, chat 45 to 52. The owner relaxed the bound of `generate`, `edit` and their repairs to at least 23 % shorter (chat stays at 20 %). Sizes above are measured with these lines (`generate`, `edit` and repairs 23.4 % to 26.5 %; chat kinds 20.5 % to 26.0 %).

### 3. What is not cut, and why

- **The injection line**, word for word: the injection posture (`prompt-builder` "The prompt-injection posture") and the four injection cases.
- **The answer shapes** of `generate` and `edit`, the chat "text" line and the scoped "never answer with the widget alone": the parser and the `chat@3` fixes (one top-level `widget`, no double quotes in `text`) depend on them.
- **Every cross-domain example.** Each was added after a measured failure (polarity, joins, table, data checks, ask, chat question form, forecast). They are shorter or folded into their rule, none is dropped. The examples keep their exact parts that a check reads: "more than 50 values" (`assumptions_include more than 50`), the two data-check assumption sentences, the full clarification JSON of the genre example (the `chat@3` cause was a message instead of a question).
- **The second half of the filter-only line** (with a measure or a widget, build it, no Filter, an assumption that says more than 50 values): it is the fix of `filter-rule-and-case-fixes` for Sonnet asking 5 of 5 on `crm-filter-by-lead-name`. It stays in the same place, after the forecast line.
- **"MUST"** in the chat words line, the decision order, "Ask no second question" (as "with no second question about it"), "Never mix kinds or pick one yourself", "Never let … stand in", "Never leave rows out without an assumption", "never pick a direction to look decisive": each names a failure mode that a case measured.
- **The query vocabulary lines** (`Aggregations`, `Operators`, `Buckets`): they come from the adapter's capabilities and differ between dialects.
- **The question setting and the families**: the ask lines stay out of the repairs, the join and data-check lines stay out of the families without them, so the plain prompts get the full saving.

What is dropped outright (said nowhere else in the prompt): "Place a new widget where it overlaps none" (the layout line says widgets must not overlap, and the validator checks it), "the field of threshold is a number, currency or percent column" (the validator says so in `invalid_value`, which a repair receives), and in the DataTable note "Only a delta column has previous and polarity" (the props line marks both as optional on a column, the delta rule says what they are for, and the validator refuses them on another type).

### 4. New ids, one per text

Every system text changes, so every table takes the next free number per kind: no-question tables `generate` 35 to 38 (chat 33 to 36), question tables 51 to 54 (chat 49 to 52); 27 to 46 (chat 25 to 44) named the wordings measured in the billed runs (`6274dc8f`, `d55511a7`, `0ca6efe0`, `125006d3`) and are never built again. This keeps the existing pattern (four no-question tables, then four question tables; generate kinds share a number, chat kinds share one) and never reuses a number that named another text. 11 to 14 (chat 9 to 12) stay skipped.

### 5. Hash tests: record the new texts, drop the undo chain

Today `packages/model/test/change-lines.ts` swaps the filter-only line back, removes eight lines and maps ids back twice, so that `join-prompt.test.ts`, `selection-fit-same.test.ts` and the data-check structure tests keep the hashes recorded before `prompt-rules-mixed-value-and-entities`. That only works while new text is added in whole lines next to the old ones. Here every line changes, so an undo would need the whole old text in the tests, which then pins a text nothing builds. Instead:

- `change-lines.ts` and every use of `withoutChange`, `undoChange`, `oldId` and `filterOldId` are removed.
- `join-prompt.test.ts` ("the prompts of the schemas with no relation") and `selection-fit-same.test.ts` record their hashes again from the new texts, with the new ids; their inputs stay.
- One new table in `packages/model/test/prompt-texts.test.ts` records the hash of the system message for the 7 shapes (6 kinds and the scoped chat turn) × 4 families × 0 or 2 earlier clarifications (56 rows), from fixed fixtures, so any later change of a line shows up as a hash change with a reviewable diff of one table.
- Structure tests (each line once, in its place, per kind, family and question setting; no seed word; `clarification` absent with no question) are written against the new lines, as constants copied from the spec.
- `select@2` keeps its recorded hashes unchanged: the selection prompt shares no text with these messages.

The old texts stay readable in git history and are named by the ids in the eval records; nothing needs them at run time.

### 6. The budget: keep 24 500

The saving is 2 311 (`generate`, plain, no question) to 4 055 (`chat`, both, question) characters per prompt. What a lower budget would leave for the schema (and the request, history, dashboard and previous answer), with the largest system message of each flow:

| Budget | `generate` both, question (11 964) | `chat` both, question (15 022) | Largest `simple` case (20 070) |
| --- | ---: | ---: | ---: |
| 24 500 today, old text | 8 879 | 5 423 | 459 spare |
| 24 500, new text | 12 536 (+41 %) | 9 478 (+75 %) | 4 430 spare |
| 22 000, new text | 10 036 (+13 %) | 6 978 (+29 %) | 1 930 spare |
| 20 000, new text | 8 036 (−9 %) | 4 978 (−8 %) | 70 over |

Recommendation: keep 24 500. At 20 000 the room for a `generate` schema is smaller than today, a real chat with 12 turns of history (up to 4 800 characters) would push a mid-sized schema into table selection sooner, and the table-selection tests that pin which tables fit would move together with the prompt change, so a pass-rate change could not be told apart from a fit change. 24 500 characters are about 8 200 tokens, inside the Ollama default context of 16 384 with 3 072 output tokens. A lower budget is a separate decision with its own offline fit run, if the owner wants it for cost on large schemas.

### 7. Cost and speed, honestly

On Anthropic the system message is a cache read after the first call (0.01, 0.10 and 0.20 USD per million tokens on Haiku, Sonnet and Opus), so the shorter text saves little money there: about 1 % of a full run, which is dominated by output tokens. The saving is in input tokens per call, about 700 to 1 500 fewer (2 400 to 5 000 characters at about 3.4 characters per token), which matters where there is no cache (Ollama, most `openai-compatible` servers, the first call of every cache window), for time to first token, and for the room the schema gets. The run record measures the token sums against the latest records (`eval-measurement` "Accepting a prompt that only gets shorter").

### 8. Evals and cost

Full runs of every case on the three models: the 93 `simple` cases static, the 11 `erp` and `enterprise` cases with `--execute` (the 2 offline-only cases skipped), `--repeat 5`, `GENERATE_ATTEMPTS=1`, `--debug-raw`. Estimate from the measured per-run tokens of each case in the latest committed reports (`prompt-rules-mixed-value-and-entities` `after`, `h-new`, `s-t`, `s-e`, `o-t`, `o-e`; `table-selection/rerun` `s-new`, `s-guard`, `o-new`, `o-guard`; `filter-rule-and-case-fixes`), the tier average for a case with no report on that model (49 of 104 on Sonnet and Opus), and 25 % fewer cache-read tokens:

| Run | Input | Output | Cache read | USD |
| --- | ---: | ---: | ---: | ---: |
| Haiku 5.5, 104 × 5 | 0.76 M | 0.32 M | 1.75 M | 0.25 |
| Sonnet 5.5, 104 × 5 | 0.91 M | 0.18 M | 1.71 M | 3.83 |
| Opus 5.5, 104 × 5 | 0.89 M | 0.21 M | 1.68 M | 8.15 |
| **Total** | | | | **about 12.2 (11 to 14 with variance in output length)** |

Rates: Haiku 5.5 0.10 / 0.50 / 0.01, Sonnet 5.5 2 / 10 / 0.10, Opus 5.5 4 / 20 / 0.20 USD per million input / output / cache-read tokens. The cap is the owner's 35 USD, stop at 32, shared with the AdventureWorks real-schema task; the lead keeps the running total from the `tokens` of each report. The record of `filter-rule-and-case-fixes` puts the running total of the 2026-11-22 cap at 19.53 USD; if that spend counts against this cap, 12.47 USD are left before the stop line, which this run alone nearly uses (open question 1). Order: Haiku, then Sonnet, then Opus; the lead stops and reports when the next run's estimate would pass the stop line.

Acceptance (`eval-measurement` "Accepting a prompt that only gets shorter"): no case that was 5 of 5 on a model in the latest records drops below 5 of 5 on it; a case with no record on a model reaches at least 4 of 5; every miss has a root cause from `--debug-raw` in the record; `compare --min-repeat 5` of the full Haiku run against the latest full Haiku record shows no blocking drop.

## Risks / Trade-offs

- **Wording carried behaviour.** Some lines were long because a shorter one failed (the filter-only line, the chat question example, "MUST"). Those parts are kept whole; the rest is a bet that the rule, not its length, did the work. The three-model run with no 5-of-5 drop is the gate, and a miss with a cause in the new text gets a fix in this change, not a rerun.
- **Every rule changes at once.** A drop cannot be pinned to one line by the numbers alone; `--debug-raw` and the per-line table above (rule → guarding cases) are how the RCA finds it. A second, smaller targeted run is in the cost margin for one fix.
- **No chat case for the chat forecast and filter-only lines.** Both are measured on `generate` only. No new case is added here (no new scope); this is a known gap, not a new one.
- **Haiku's known unstable cases** (`infra-top-3-cpu-hosts`, `crm-period-ambiguous-month`) may miss one run without a cause in the text. Rule 1 applies anyway: they were 5 of 5 in the latest record, so a miss needs an RCA, which may read "known instability, no cause in the text" and then the owner decides.
- **The public catalog** (`catalog.v2.json`) carries shorter usage notes. It is meant for models; a person reading it gets less prose about DataTable columns, which the props schema in the same file still describes.
- **Budget pressure later.** With about 4 400 characters spare on the tightest simple case, the next rules fit without raising the budget; the owner rule still asks for a diet before the next raise.
