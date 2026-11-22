## Why

The model prompt has a character budget of 18 000 (`promptLimits.budgetChars`, `prompt-builder` "Limits and input checks"). The system rules already take about 11 500 characters, and about 14 200 with the paused rules of `prompt-rules-mixed-value-and-entities` (#600). That leaves 3 500 to 5 500 characters for the schema: two or three real tables of 15 to 20 columns, or about nine small ones. The tables that do not fit are left out in catalog order, and nothing tells the person. On a real database of 30 to 200 tables the model then says that a table does not exist, or it builds from the wrong table. Measured: with the paused rules the shop eval seed (12 small tables) already loses `regions`, `shipments` and `warehouses`.

Raising the budget does not fix this. The default `num_ctx` of a local Ollama is 8192 tokens (`packages/model/src/ollama.ts`, `docs/model.md`), and Ollama cuts a prompt that does not fit without saying so.

On 2026-11-22 the owner approved the direction: build table selection now, as a two-step request with a deterministic fallback. No new prompt rule lands until this is in, so #600 stays paused.

## What Changes

- **Table selection, only when the full schema does not fit.** The flow first builds today's prompt on the full schema. That step is pure and costs no call. When the prompt leaves no table out, nothing changes: the same messages, the same prompt ids, the same hashes, one call. When it leaves tables out, selection runs:
  1. **Step 1, the selection call (`select@1`).** The model gets a compact catalog and the request. The catalog is one JSON line per table: the table name, its visible column names (no types, no values) and the tables it holds a key to. The model answers strict JSON: `{"tables": [...]}`, at most 8 names, most relevant first. When no table can answer and a question is still allowed, it may answer with a clarification instead. The answer is validated: only names that exist in the catalog are kept, duplicates are dropped, and the list is capped at 8.
  2. **Step 2, today's prompt on the chosen tables.** The schema given to `buildPrompt` is the chosen tables plus their join neighbours (the tables one relation away; tables that connect two chosen tables come first), at most 12 in all, and the relations among them. The prompt ids and the text of step 2 are unchanged (`generate@6` … `@10`, `chat@4` … `@8`), so the step-2 prompt is exactly what `buildPrompt` gives for that smaller schema.
- **A deterministic filter as the safety net.** It matches the words of the request against table and column names: lowercased, split at `_`, camel case and digits, plurals reduced, a short stop list, no synonym table. It then adds foreign-key neighbours, with a fixed order. The filter is used when step 1 fails: an invalid answer, no valid name, a timeout of the selection call, or a question that is no longer allowed. The same scoring also orders the catalog when the catalog itself is too large to list in full.
- **Chat and edit.** The tables the dashboard already uses are always included: for a scoped turn and for an edit, the tables of the selected widget come first. A repair reuses the selection. `GENERATE_ATTEMPTS` reuses it too. There is never a second selection call.
- **Wide tables.** When selection runs, the columns of a table whose names match the request move to the front before the existing 60-column cut. A column at position 110 that the request names is then seen. The catalog lists at most 40 columns per table, matching ones first, plus a count of the rest.
- **Views (owner's addition of 2026-11-22).**
  - The catalog marks a view or materialized view (`{"view": true}`), and the selection prompt says that a view is a prepared, curated table, preferred when it answers the request.
  - The filter gives a matching view a fixed bonus of 2.
  - Views have no foreign keys, so they bring no neighbours and are never dropped for lacking them.
  - Step 2 keeps today's view handling (`kind`).
  - The docs recommend that the admin of a large database create views for the main questions and grant the read-only role access to those views only. The schema then fits, with no new code.
- **What the person sees.** The answer of a turn notes the tables that were used, for example "Looked at 7 of 184 tables: orders, customers, regions and 4 more. To use another table, name it in your message." The note appears in the chat panel under the assistant's answer and in the `selection` field of the generate, edit and chat responses.
- **Admin hint.** On a source of 50 or more tables, admins (only) also see a short muted hint next to that note. It suggests views and links to the guide; editors and viewers see only the note.
- **Egress.** The catalog carries only names that step 2 would send anyway: table and column names of visible columns, and relation targets. It carries no type, sample, category value, row count, data check or key column. `describeEgress` is unchanged, and the Egress requirement, `docs/security.md` and `docs/model.md` say so.
- **Trace, budgets and reports.** The trace gains `selection` (only counts, codes, durations and usage, never a name), and `promptIds` starts with `select@1` when it ran. Token budgets count the selection call. Eval reports record the selection per case.
- **Evals in three tiers** (the owner's requirement of 2026-11-22):
  - **simple**: today's seeds, which fit the budget. Their 89 cases must stay byte for byte unchanged: no `select@1`, the same prompt hashes.
  - **medium**: a generated `erp` seed of 45 tables of 10 to 20 columns.
  - **heavy**: a generated `enterprise` seed of 200 tables and 6 views, with 12 wide tables of 80 to 160 columns, distractor tables with similar names, the target tables deep in the catalog order, and a case where a view is the right answer.

  Each new tier gets cases that need tables far down the catalog, a join across chosen tables, a chat case on an existing dashboard, an unanswerable case and a fallback case, with offline scripted answers that include the selection answer. A generator script, not hand-written SQL, builds the seeds deterministically, and they load into Postgres for the "static schema equals introspection" test. Per-tier limits (catalog size in characters and estimated tokens against `num_ctx` 8192, and the selection latency) are measured and reported.
- **A billed measurement for the lead only**: all three tiers on Haiku, Sonnet and Opus. The estimate is in `tasks.md` and the cap is the owner's to set.

Out of scope:
- RAG or embeddings over the schema. This is a later option when names alone stop being enough, for example cryptic names on a source of thousands of tables.
- Caching a selection.
- Raising `budgetChars` or `columnsPerTableMax`.
- New rules in the step-2 prompt.

## Capabilities

### New Capabilities

- `table-selection`: when selection runs, the filter, join neighbours, chat and edit pinning, repair reuse, the result field, the trace and budget accounting, and the column order of wide tables.

### Modified Capabilities

- `prompt-builder`: the selection prompt and its catalog (ADDED, `select@1`, `selectionLimits`). No existing requirement changes, and the step-2 prompts keep their ids and text.
- `model-provider`: "Egress" (MODIFIED: it says what the selection call carries; `describeEgress` is unchanged).
- `dashboard-generation`: "The trace" (MODIFIED: `selection` and `select@1`).
- `generation-api`: the `selection` field of the generate and edit responses (ADDED).
- `chat-panel`: the note on the tables that were looked at (ADDED).
- `eval-harness`: the three tiers, the generated seeds, the new cases, two checks and the report fields (ADDED).

Archive order: the open change `prompt-rules-mixed-value-and-entities` modifies `prompt-builder` "Prompt versions for sources with relations" and "… data checks" and `eval-harness` "Static data checks of the seeds". This change modifies none of those, so the two changes can be archived in either order. The MODIFIED texts are built on `main` at `e7ad70b0`. When #600 resumes after this change, the shop seed no longer fits with its rules, so its 13 shop cases (and every case on a seed that stops fitting) need a selection answer first in their scripted files. Task 10.1 records that hand-off.

## Decisions of the owner (2026-11-22)

The owner approved the change with these answers to the open questions below:
1. The selection step may ask a question when no table fits: yes.
2. The caps (8 chosen, 12 in all, 40 catalog columns, 20 000 characters) are accepted for v1.
3. Columns of wide tables that the request names move ahead of the 60-column cut, only when selection runs: yes.
4. The billed cap is 25 USD in all; stop and report at 20 USD. Haiku runs first; Sonnet and Opus run only if no Haiku tier is below 80 %.

The owner also added views (marking, preference, filter bonus, neighbour rule, docs, the admin hint, eval views). They are in this change.

## Open questions for the owner

1. **Can the selection step ask a question?** When no listed table can answer, the selection model may return a clarification whose 2 to 4 options are kinds of data or tables, while a question is still allowed. The alternative is to always return a list, possibly empty, and let step 2 work on the first tables in catalog order. *Recommendation: allow the question.* An empty list followed by step 2 on unrelated tables is the bug this change removes. The heavy-tier unanswerable case measures whether the question is asked too eagerly.
2. **The caps: at most 8 tables chosen, 12 with neighbours, 40 catalog columns per table, 20 000 characters for the selection prompt.** *Recommendation: accept these numbers for v1.* They are constants in one place, and the billed run reports how often a cap was hit. Change them later by a delta if the measurement shows a need.
3. **Column order for wide tables.** When selection runs, columns whose names match the request move to the front before the 60-column cut. That is the one place where step 2 differs from "today's prompt on fewer tables", and the ids stay the same because the system text is unchanged. *Recommendation: keep it.* Without it the heavy tier's wide-column case cannot pass, and the person's own wide tables behave the same way. The other choice is to leave the column order alone and record the limit.
4. **The billed measurement.** All three tiers on Haiku, Sonnet and Opus are estimated at about 15 to 22 USD (`tasks.md` 9.1). *Recommendation: set the cap at 25 USD, stopping at 20 USD, and run Haiku first.* Sonnet and Opus run only if Haiku shows the pipeline works (no tier below 80 %).
