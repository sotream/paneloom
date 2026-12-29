## Context

Issue: https://github.com/sotream/paneloom/issues/1270. Measured with `buildPrompt` on a one-table, 21-column source, realistic widgets (about 530 characters each in the short form) and 12 history turns:

| Widgets | Chat prompt | Tables sent |
| --- | --- | --- |
| 18 | 24 277 | 1 (repair: 0) |
| 21 | 23 467 | 0 |
| 24 | `prompt_too_large` | none |

At 12 widgets, a repair after a 12-widget answer (previous answer cut at 6 000) is also `prompt_too_large`. A scoped turn at 24 widgets is about 21 600, which is why a selected widget works.

## Goals / Non-Goals

Goals: the five points of the decision below. Non-goals: prompt text changes, a shorter dashboard format, edit or generate flows.

## Decisions

### Her decision (https://github.com/sotream/paneloom/issues/1270)

**Decision**
1. Chat works up to the 24-widget limit, with or without a selected widget. How to make the prompt fit is the engineer's call.
2. Keep the new widgets that pass validation and say what is missing: "Added 9 of 12 widgets. 3 could not be built."
3. If a request still doesn't fit: "This dashboard is too big for that request. Select one widget and ask again, or add fewer widgets at a time." No Retry.
4. The limit of 24 stays, and the chat says it before the person hits it: after an answer that adds widgets and leaves room for 4 or fewer, "You can add 4 more widgets to this dashboard."; at 24, "This dashboard is full: 24 widgets."; a request for more than fits adds the first ones, "Added 4 of 12 widgets. A dashboard can hold up to 24."; a request at 24 changes nothing, "A dashboard can hold up to 24 widgets. Remove one to add another." with no Retry.
5. Hide the "Looked at 1 of 1 tables" line when the source has one table.

**Why**
- A person can't tell that size is the problem. The current text sends them to reword a request that cannot work.
- One broken widget should not cost the person the rest.
- A limit that is named in time is a fact to plan with. Named after a failed request, it is an error.

**Rejected**
- Lowering the limit to 20: it hides the problem, and wider sources would fail earlier.
- Naming the limit from the first widget: most dashboards never come near it.
- Changing only the error text: the dashboard would still stop accepting changes.
- Selecting a widget as the only way: it can't add widgets or change several at once.

### Engineering

**E1. A bigger budget only when the dashboard is big.** A new exported constant (not a key of `promptLimits`, whose shape tests read):

`chatRoom = { bigDashboardChars: 3000, schemaChars: 8000, maxChars: 39000, keepTurns: 2, keepPreviousChars: 1000 }`

In `buildPrompt`, for unscoped chat with `dashboardJson.length > bigDashboardChars`: `fixed` = system + `firstUser` without the schema block + previous answer + issues; `budget = min(maxChars, max(chatBudgetChars, fixed + schemaChars))`. While `fixed + schemaChars > maxChars`: drop the oldest history turn (down to `keepTurns`), then shorten `previous` (down to `keepPreviousChars`). Dashboards in eval cases are at most 1 200 characters, so measured prompts do not change. 39 000 characters is about 13 000 tokens, which with 3 072 output tokens still fits the Ollama default `OLLAMA_NUM_CTX` 16 384.
Rejected: raising `chatBudgetChars` for everything (changes which tables large sources send, so needs an eval, and grows every turn's cost); a shorter dashboard format or a new prompt rule (the model must write a replaced widget in full from it; needs an eval).

**E2. No empty schema.** `chatTurn` checks `stats.tablesIncluded === 0` on each prompt it is about to send (first, after `fitStepTwo`, repair) and ends with `prompt_too_large`. `buildPrompt` itself is unchanged here, because `fitStepTwo` relies on a zero-table result to cut columns.

**E3. Salvage in `chat.ts` only.** `evaluate` collects faults of new widgets apart from the rest. If the rest is empty and at least one change is valid and the dashboard validates, it remembers a candidate (keep the one with the most new widgets, earlier on a tie). It still returns the faults, so the repair runs as today. Any end other than success, clarification or `cancelled` uses the candidate. A repair that succeeds with fewer new widgets than the first answer listed gets the same "Added m of n" text. The text is composed by code and replaces the model's. `ChatResult` gains `dropped` (the number of new widgets left out).

**E4. Evals stay strict.** `packages/evals/src/runner.ts` counts a result with `dropped > 0` as failed, so scores keep meaning what they meant.

**E5. Room is stored.** The backend writes `detail.room` (24 minus the widgets after the change) when a change added a widget and `room <= 4`.

### The "Looked at 1 of 1 tables" line

It appears because the crowded schema starts table selection. E1 removes that for one-table sources; the panel also hides the line for `total` 1, as decided.

## Risks / Trade-offs

- [A turn on a big dashboard costs more tokens] Only above 3 000 characters of dashboard, at most about 1.6 times.
- [A model that obeys "at most 24 widgets" adds only what fits, or answers in words] Then code cannot know that 12 were asked for: the "full" line still shows, "Added 4 of 12" does not. Making it certain needs prompt text and an eval; recommended default: accept.
- [`Ollama` and OpenAI-compatible providers answer at most 3 072 tokens] Adding about a dozen widgets at once may end as "too long ... cut off", which already has its own text. Not changed here.
- [A dashboard of very long widgets on a source with relations can still exceed 39 000] It gets the "too big" text.

## Open Questions

- A replaced widget that fails: keep the other changes too? Default: no, the whole turn fails as today (her decision speaks of new widgets).
