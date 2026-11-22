## Context

`packages/model/src/prompt.ts` on `main` at `809c2413`: where a question is allowed, `systemMessage` adds the clarification line, `SIZE_RULE`, `ASK_RULES` (two "Also ask" lines and their example; not in a repair), then the forecast line, the filter-only line and the library forecast example. `chatSystemMessage` has the decision order, the clarification shape, `SIZE_RULE`, the missing-name line, `ASK_RULES`, the question form, the message rules, the answer-to-a-question line, the forecast line and the filter-only line. The filter-only line is in all six kinds, a repair included, so all four question-allowed families change and the four no-question families do not.

## Decisions

### The wording

The owner's text, word for word, for `generate` and its three siblings; for chat the same with "question" for "clarification" and no Dune example, as the chat line had before. The first sentence narrows the trigger ("nothing but", "no measure and no other widget"); the second says what to do otherwise and points to the Filter rule of the shared rules, so a model that reads the line as one more reason to ask is told the opposite case in the same line.

### The place: not moved

The line stays where it is (after the forecast line). Moving the three lines above `SIZE_RULE` would put them right after "Ask when the request names no measure or criterion ...; otherwise do not ask", where they read as more reasons to ask just as much, and it would split the forecast line from the "Also ask" lines only in `generate` (chat has no such order). The new wording carries the fix by itself; keeping the place keeps the change one line per prompt, so the targeted eval measures the wording alone and the hash tests undo it with one swap (`packages/model/test/change-lines.ts`: the new line back to the old one, the id back by four, then the earlier undo).

### The budget: 24 500

The new line is 202 characters longer in every question-allowed prompt. Offline at 24 000:

- `chat-join-add-widget` had 5 characters left and `chat-join-replace-selected` no longer fitted, so it ran table selection (the simple-tier guard wants 100 to spare and no selection);
- the step-2 repair of `erp-spend-by-supplier-country` with the largest request and previous answer (`step-two-fit.test.ts`) lost its relations (`repair@25` instead of `@26`).

A shorter wording saves at most about 40 characters and drops part of what the owner approved. Raising both budgets by 500 restores every margin (the `shop` chat cases have about 460 left) and keeps the step-2 repair in the join family. 24 500 characters are about 8 170 tokens; with 3 072 output tokens that is within the Ollama context of 16 384 (`OLLAMA_NUM_CTX` unchanged). A schema that was cut before keeps up to 500 more characters of tables; the simple tier is not cut either way, so its prompts differ from `main` only by the line.

### The harness and the cases

- `SCALE_BOUNDS` (`\b0\s*(?:to|-|–)\s*100\b` and `\b100\s*%`, case-insensitive, each behind `(?<!\d[.,\s]?)` so the tail of "12,100%" or "1 100%" stays) is removed from an assumption before `DATA_NUMBER` is tested; "about 4500 leads" still fails.
- `hd-the-urgent-ones`: `any_of` [question with 2 to 4 options] or [ok, no error widget, `filter_on_any` on `priority` with the seed's urgent values `High`, `high`, `P1` (`eq` one, or `in` any non-empty ordered list of them, since `filter_on_any` compares values exactly), `assumptions_include` `urgent.*(high|p1|priorit)`]. A filter on `low` with the same assumption fails. `assumptions_include` matches case-insensitively, as for every case. The scripted answer (a question) is unchanged.
- `crm-direction-average-deal`: `polarity_not_inverted` `higher_is_better`. Neutral when unclear stays covered by `infra-direction-host-count` and `crm-direction-source-table`.
- `hd-filter-by-ticket-number`: `ticket_no` has more than 50 values in the helpdesk seed; the answer must be a KpiCard, no Filter on `ticket_no`, and a "more than 50" assumption. It is a filter case on another domain than CRM, so a fix fitted to the lead-name wording shows.
- Guard hashes: the scripted files of the two changed cases do not change, so `simple-tier-guard.test.ts` keeps its hashes and lists the new case as added later; the tester's `tester-main-hashes.json` gets the new hashes of the two case files.

## Risks

- The broader "build" reading could make a model build a Filter-less dashboard for "Add a filter for the lead name." `crm-lead-name-filter-only` still expects a question and is part of the targeted eval.
- The budget is a second change in the same pull request; the targeted eval runs with both, as they ship together.
