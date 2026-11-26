## Context

- The source is the RCA of the second full run: `main` a63cdccc, `generate@99` to `@102` and chat `@97` to `@100`, compared with the first run at d80d42f4. The changes between the runs were `full-run-prompt-fixes` and `full-run-check-fixes`.
- The validator was run offline on the failing answers of `shop-headcount-per-manager` and `shop-customer-order-totals`:
  - the first attempt gives only `unknown_key` at `/widgets/0/props/assumptions`;
  - the repair gives only `invalid_value` at `/widgets/0/props/columns/2/polarity` ("Only a delta column has polarity.").

  Semantic checks run only on a widget whose shape parses, so the second issue was hidden until the single repair (`GENERATE_ATTEMPTS=1`) had been spent.
- The readable-names line ("title, label, assumption, question") is the same in both runs, so it cannot be what raised the Sonnet rate. The rise is clustered by case: `chat-add-first-message` 0/10 → 8/10, `crm-leads-per-month` 0/5 → 5/5. That points to sensitivity to the prefix, on top of a structural gap: the key list leaves out `assumptions`. Haiku and Opus put it in `props` 0 times in both runs.
- Lengths were measured offline on a63cdccc with the inputs of `prompt-texts.test.ts`, and the room with the scripted provider of `prompt-room.test.ts`. The new phrases were put in for the measurement and taken out again.

## Decisions

1. **List `assumptions` where the other keys are listed (P1).**
   - The key list is the shape the model copies; the separate assumptions line says what goes in it.
   - The key goes last, after `"confidence"`, so no other key moves.
   - `edit` and `edit-repair` say "the replacement widget as one JSON object" and list no keys, so they do not change for P1.
   - A Filter may carry `assumptions` under the schema (optional key). The list naming it for every widget does not make a Filter invalid.
2. **Put the Filter-not-built case in the checklist (P2).**
   - The model writes assumptions from the checklist "how the measure is defined, the period …, what is excluded". It does not look back at the Filter line.
   - The phrase "a Filter asked for but not built" names the case and leaves the wording to the Filter line, which already says what the assumption says.
   - The line is shared by every kind, so `edit` and `chat` get it too. Nothing else changes in the line.
3. **Give the chat question its outcome, minimal form (P3).**
   - Only the clarification line shows the wrapped form, and the decision line's case (2) says "a clarification", the word the contract uses.
   - The two examples (genre and top ones) keep `{ "clarification": … }`. The parser reads both forms the same (`output-parsing`), and changing the examples would cost 56 characters that nothing needs.
   - Generate and edit are not touched: they have no `outcome`, and their parser does not read the wrapped form.
4. **Move the room bounds, cut no text.**
   - The `shop` chat cases had 11 characters of room after `full-run-prompt-fixes`; chat-allowed messages grow by 82.
   - The owner's rule is that existing prompt text is never cut for room, so the bounds move. Decided by the owner (2026-11-26): at most 20 500 (measured 20 371) and at least 4 000 to spare (measured 4 129), which leaves room for the next small chat change.
   - The real budget (`promptLimits`, 24 500) does not change. The schema keeps 4 129 characters on the tightest case.
5. **All eight tables move.** P1 and P2 are outside the question block, so with 2 earlier clarifications every message changes as well.

## Decided by the owner (2026-11-26)

- The change is approved with the room bounds at most 20 500 and at least 4 000 to spare, not the 20 400 / 4 100 first proposed.
- The two chat examples stay in the plain form. Switching them to the wrapped form (+56 characters) is a later change, made only if the targeted Haiku chat set is below 9/10.
- "The shortened system text" is extended by scenarios, as in `readable-names-model` and `full-run-prompt-fixes`; its templates are not rewritten in this change.
- Assumptions written on a Filter (a risk of the key list) are watched in the full run.

## Measurement

Budget: 86.538 USD spent; the owner raised the cap to 105, stop at 102. Check the running total before each model and each step.

1. **Targeted, billed, static** unless noted, after the implementer's pull request is on `main`. `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--debug-raw`:
   - Haiku, `--repeat 10`: `chat-clarify-vague`, `chat-person-means-owner`, `chat-average-value-asks`, and the guards `chat-missing-column-no-candidate`, `chat-refuse-capability`, `chat-refuse-scoped-add`, `chat-answers-a-question`. About 0.02 USD.
   - Sonnet, `--repeat 10`: `crm-filter-by-lead-name`, and the guards `crm-lead-name-filter-only` (must still ask) and `hd-filter-by-ticket-number`. About 0.14 USD.
   - Sonnet, `--repeat 5`: `chat-add-first-message`, `crm-leads-per-month`, `infra-disk-table`, `shop-avg-customer-age-by-status`. This probes `assumptions` inside `props` on the first attempt. About 0.17 USD.
   - Sonnet, `--repeat 10`, execute on a throwaway PostgreSQL bound to 127.0.0.1: `shop-headcount-per-manager`, `shop-customer-order-totals`. About 0.36 USD.
2. **Full, billed, after step 1**: Haiku then Sonnet, the simple, new (`erp`, `enterprise`) and AdventureWorks tiers, `--repeat 5`, execute, `--debug-raw`, `GENERATE_ATTEMPTS=1`. About 6 USD from the token sums of the second full run.
3. **Groq, free, later**: the three models of `full-run-prompt-fixes` on the step-1 cases, `--repeat 3`, after `main` has the change.

Acceptance:
- The step-1 targets are at least 9/10 (Haiku chat set, Sonnet filter set and the shop pair), and the guards keep their outcome.
- Sonnet's first-attempt `assumptions` inside `props` falls well under the 103 / 473 of the second full run; the count comes from `debug-raw.jsonl`.
- Every failed run, Groq included, gets a root cause. A miss caused by the new text gets a wording fix (new ids) and a targeted rerun within the budget.

## Risks

- Naming `assumptions` in the key list may make a model write assumptions on a Filter. This is valid and harmless; the full run shows how often it happens.
- "a Filter asked for but not built" may lead a model to write a Filter assumption when no Filter was asked for. The `chat-add-*` and filter cases of the full run measure that.
- The wrapped clarification shape in the chat may push a model to wrap other answers, or to answer `"outcome": "clarification"` with a third key. Such an answer is read as today, an `invalid_value` and a repair. The chat guards measure it.
- The room bounds now have 129 characters of margin each (20 500 − 20 371, 4 129 − 4 000). A chat text change larger than that has to move them again.
