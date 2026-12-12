## Context

- `value-merge-rules` (archived 11 Dec) stores a rule per text column, applies it as a `CASE` over the exact raw values in every query that reads the column as a value (a filter compares the `CASE` with the filter's value, so a filter `Open` matches every spelling, and a filter `open` matches none), and keeps all prompt text unchanged (“Any prompt change … is task group 4 and needs the owner's OK and a full eval run”, task 4.1: “Needs owner OK + full eval run … a full Haiku and Sonnet run (about 6 USD)”).
- A stored assumption is a bare string of at most 160 characters (`widget-assumptions`) with no column and no kind. Choices keeps the model's old line below the rule row (`widget-inspector`).
- Category `values` already go to the model, on by default, for a text column of at most 20 values that is not hidden and does not look personal (`category-values`). `city` is on the personal list, so a city column carries no `values`.
- The prompt has eight system tables (`promptVersions` and the join, signal, clarify families), 56 recorded hashes and a size bound of 85 % of the length before `prompt-diet` (`prompt-builder`, “Size bounds after widget-rows”).

## Decisions

### 1. The model gets the names, never the spellings, and only where it already gets the values

A rule's name is something a person typed or chose from a column's values. To keep the egress where it is, `"merged"` lists names only for a column that carries `values` in the same prompt: the model already sees every value of that column, so a name adds nothing new but a person-typed string. Any other column with an active rule gets `"merged": true`: the model learns that a rule exists, which is enough for the two lines it must follow (never write a spelling assumption; name the column), not enough to filter by the name. A request that names the value (“only Kyiv”) still works, because the compiler's filter matches the name (`query-compiler`, “A filter”). Spellings are never sent.

The consequence for `city`: a city column gets `true`, so the model cannot be told the name “Kyiv”. The owner's decision of 2026-11-16 says “Generate, edit, chat unchanged: city values still never go to the model”. This design respects it. If the owner wants the names of city rules in the prompt as well, it is one rule in the backend and a new egress decision (owner decision 2).

### 2. The assumption column is a field of the widget, not a changed assumption

Options considered:

- An assumption as an object `{ text, column }`: changes the shape of a list that every reader (Copy for AI, exports, the frontend, validators, stored dashboards) reads as strings.
- A prefix or a fixed phrase in the sentence (“[city] …”): it is the word matching the designer ruled out, moved into the model.
- A separate optional `spellings` list of `{ assumption, column }` (chosen): old dashboards and readers are unchanged; the code hides an assumption only when the model said which column it is about and a rule exists for it.

The cost: a new optional widget key in the catalog and the model's key list. It is written only when the assumption is about spellings, and checked by the validator (index in range, once, at most 6).

### 3. Hide, do not strike

The designer's answer (#1018, 2): hide while a rule exists; if hiding cannot be reliable for old widgets, keep the old line below, not struck out. Now: hidden for a widget that has the entry; old widgets keep their line. The assumption stays stored and returns when the rule is removed; Copy for AI and exports are unchanged. A line about spellings that the model writes without an entry stays visible (an honest line is not worse than a hidden dishonest one).

### 4. The lines are in every table

The two lines go in the system text of all eight tables, as `widget-rows` did, so that `generate`, `edit` and `chat` behave the same and the recorded hashes are one set. The cost is about 650 characters in every system message (measured when the text is final) and a full run. The alternative, a ninth to sixteenth table used only when a rule exists, leaves every case without a rule byte-identical, so the existing eval could not regress for them, but it doubles the tables and the hashes (56 more) and makes the rule-aware text a path that real runs rarely take. Default: all tables, the precedent; owner decision 3.

The bound rule is the owner's: never cut existing wording for room; the bounds move (85 % to the next whole percent that holds the new lengths; the room bounds by the added characters).

### 5. The example and the wording rules

Lines are for the owner's review. The example is a plant column (`Fern`), a domain no eval case uses (`eval-measurement`); no table or column name or wording from a dataset where the problem was found. The eval cases use the helpdesk `status` and the shop `market` columns, which are in the cases already, not in the prompt.

## Eval and cost

The rule of `eval-measurement` applies: a run record under `docs/eval-runs/value-rules-in-prompt/` with `--repeat 5`, measured baseline and result on the same suite, `paneloom-eval compare --min-repeat 5 --require-gain --current`, no case below its baseline, the overall rate not lower. The last full run (`docs/eval-runs/widget-rows-name-once`, 116 cases, 580 runs per model): Haiku 0.339 USD, Sonnet 4.880 USD, 5.219 USD in all, at 0.10/0.50 (Haiku) and 2/10 (Sonnet) USD per million input/output tokens.

- Result run: all tiers (simple and shop 93, new 11, AdventureWorks 12, plus the 8 new cases = 124 cases), `--repeat 5`, `--execute`, Haiku 5.5 and Sonnet 5.5: about 620 runs per model, 5.2 USD scaled by 7 % more cases and about 650 characters more per prompt: about 5.7 USD.
- Baseline of the 8 new cases on the old prompt (the earlier record covers the others): 40 runs per model, about 0.4 USD.
- In all about 6 USD, and a ceiling of 8 USD with one targeted rerun of failed cases. Each failure gets a root cause (owner rule), and a prompt text change after the first run needs its own full run and budget.

The run is started by the orchestrator after the owner's OK; an implementer never runs it.

## Open questions

Owner decisions (security, prompt, budget):

1. **Prompt change.** Approve the two lines (data line, key line) and the all-tables placement. Default: yes, as drafted in `model-prompt`.
2. **Egress.** Rule names go to the model only for a column that already carries `values`; all other columns, including `city`, get `"merged": true`. Do you want the names of city rules in the prompt too? It extends the decision of 2026-11-16 (“city values still never go to the model”). Default: no.
3. **Placement.** All eight tables (default) or a rule-only family (16 tables, existing cases byte-identical).
4. **Catalog change.** A new optional widget key `spellings` (default), or leave the old line visible and only fix the filter (then the designer's “hide the line” stays unmet).
5. **Budget.** About 6 USD for the full Haiku and Sonnet run (ceiling 8 USD with one rerun); the baseline of the 8 new cases included.

Defaults chosen, for the designer:

6. Choices hides only an assumption with a `spellings` entry; old widgets keep the old line below the rule row.
7. The assumption stays stored, and returns when the rule is removed.

## Eval-case and check fixes after the first billed run (not a prompt change)

Root-cause analysis of the full run found faults in the cases and the check, none in the prompt; `prompt.ts` is unchanged by this fix.

- **Case fault:** `rules-filter-by-name` and `rules-name-not-in-values` asked "Show only the open/unresolved tickets.", which a DataTable answers fairly, while the cases demanded a KpiCard and `result_scalar`. The prompts are now "How many open tickets are there?" and "How many unresolved tickets are there?"; the filter check and the expected values (160 and 80) stay.
- **Check fault:** `no_spelling_assumption` matched the bare phrases "as stored" and "as they are stored", which also hit row and priority sentences ("Each row is one ticket as stored", "Priority is shown as stored"). The phrases are removed. The check is now column-aware: an assumption whose `spellings` entry names a column is skipped (the other check, `spelling_assumption_has_column`, still requires the entry), and without an entry it is flagged only when its text mentions the rule's column word, its readable name, or the rule's name (optional `name` on the check, set on the two cases above).

## Placement of the two lines after the A/B (a prompt change, wording unchanged)

The A/B of five direction cases at x10 on Haiku measured a regression caused by the two lines: the old prompt passed 50 of 50, the first placement (commit 1f23dd72) 40 of 50. Every failure was a KpiCard with no `polarity` key (infra-direction-host-count 4/10, hd-direction-open-tickets 8/10, the others 9/10). The lines sat between the assumptions bullet and the following bullets, so the polarity bullet moved two bullets down. The lines now come after every existing widget-rule bullet in `sharedRules()` (after the signal rules when present), so no earlier bullet changes its place relative to the old prompt. Nothing was cut or reworded; the data and key lines are the same text, and the prompt ids moved again, to `generate` 139 to 146 and chat 141 to 148 (131 to 138 and 133 to 140 are no longer built). Old order: id, query, view, [join rules], blank, assumptions, data line, key line, plain words, period, polarity, select Filter, table rules, [signal rules]. New order: id, query, view, [join rules], blank, assumptions, plain words, period, polarity, select Filter, table rules, [signal rules], data line, key line.

## Second A/B finding: signal group last, and the key of the widget (a prompt change, same two lines)

The second full run found one more placement regression. On Sonnet, crm-leads-per-month went from 5 of 5 to 1 of 5 (count_distinct instead of count): the merged lines, moved to the end, sat after the signal rules, so the signal group ("with unique use count, not count_distinct") was no longer last. The lines now sit between the table rules and the signal rules, so the polarity bullet keeps its old place and the signal rules stay last as in the old prompt; without signal rules the merged lines are last. New order: id, query, view, [join rules], blank, assumptions, plain words, period, polarity, select Filter, table rules, data line, key line, [signal rules]. The run also showed a prompt-clarity fault: one Sonnet answer put `"spellings"` at the top level of the dashboard next to `widgets` (unknown_key). The key line gained the words ", a key of the widget that carries the assumption" (49 characters, nothing else changed). The ids moved to `generate` 147 to 154 and chat 149 to 156; the two lines are 895 characters in all, the size bound moved to 92.5 % and the room bounds to 21 893 and 2 707.

## Third measurement finding: no assumption restates the merge, one entry for every spelling assumption (a prompt change, same two lines)

Haiku still wrote, in about 10 % of answers, an assumption that restates the merge ("with all spellings of Open counted as one", "shown as Open where open spellings were merged"), and sometimes a spelling assumption about an unmerged column with no `spellings` entry. The data line now says to write no assumption about the spellings of that column at all, not even that they are merged or counted as one: the reader is shown the merge on its own, so an assumption such as "all spellings of Fern count as one" is wrong. The key line says `one entry for every assumption` that is about how the spellings of a column are counted or merged. Owner-approved wording; the position of the lines is unchanged. The ids moved to `generate` 155 to 162 and chat 157 to 164 (147 to 154 and 149 to 156 are no longer built); the two lines are 1 021 characters in all (126 more), the size bound moved to 93.5 % and the room bounds to 22 019 and 2 581; nothing was cut.

## Fourth measurement finding: the merge sentence without counting words (a prompt change, same two lines)

The third wording ("not even that they are merged or counted as one", example "all spellings of Fern count as one") broke Sonnet on crm-leads-per-month: it moved from 20 of 20 to 5 of 20, using count_distinct on the unique id instead of count; the likely cause is the words "counted as one" and "count as one", which push toward distinct counting. The sentence now reads "not even one saying they are merged" with the example "all spellings of Fern are one value" (11 characters shorter); the key line is unchanged. The ids moved to `generate` 163 to 170 and chat 165 to 172 (155 to 162 and 157 to 164 are no longer built); the two lines are 1 010 characters in all, the bounds stay at 93.5 %, 22 019 and 2 581 (they hold the shorter text); nothing was cut.
