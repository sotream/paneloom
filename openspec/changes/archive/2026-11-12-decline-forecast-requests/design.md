## Context

The eval harness treats a request that the data cannot answer (category `unanswerable`) as passed when the result is a clarification or a failure, and as failed when it is a dashboard (`status_in` `clarification`, `failed`). The prompt can ask a question only while `allowed` (fewer than two earlier clarification rounds); after that it must produce a dashboard. The system text has no rule about requests for the future. `docs/eval-runs/default-category-values`: `crm-forecast-next-quarter` was 3/5 before category values and 0/5 twice after; the other unanswerable cases stay at 5/5.

## Decisions

1. **Prompt, not validator.** A dashboard of past values is valid and runs; only the request says it was meant as a forecast. The rule goes where the model reads the request.
2. **One rule, general words.** "When the request asks to forecast, predict or project values of a period that has not happened, or anything else that the stored rows cannot contain, do not build a dashboard. If a question is allowed, reply with one clarification that says the data holds only what has happened and offers what it can show instead, such as the same measure over past periods." The rule names no table, column, dataset or case.
3. **What stays the same.** A request about the past or the present, and a request that only mentions a future period as a filter on stored data (for example rows already dated in it), is answered as before. When a question is not allowed (the prompt's `allowed` is false), the rule does not apply and the model produces a dashboard as today.
4. **Example from a fourth domain.** One example in the text, from a library: "how many books will be borrowed next month?" is a request for the future, so the reply is a question offering the loans per month so far. CRM, infrastructure and helpdesk (the domains of the cases) and the delivery example of the polarity rule are not reused.
5. **Version.** The system text changes, so the four prompt versions go up by one. The rule in `docs/model.md` applies: measured before and after, no drop.
6. **Measurement plan (not run here).** `claude-haiku-5-5`, effort low, `GENERATE_ATTEMPTS=1`, `--repeat 5`, 58 cases, `paneloom-eval compare --min-repeat 5 --require-gain --current`, at most one re-run. Before: the committed after run of `docs/eval-runs/default-category-values/after` if the main commit's data block and prompt version still match it (the same prompt version and the same cases), otherwise a new before on main. After: the branch with the rule. Expected: `crm-forecast-next-quarter` from 0/5 to 4/5 or more, the other unanswerable cases stay at 5/5, no other case drops beyond the noise seen in that record (`hd-sla-by-priority-unit`, `infra-what-changed`, `crm-created-in-month`; a drop there is judged by its check codes, and the one re-run applies). Cost on Haiku: about 1.5 USD for the after run, 1.5 USD more if a new before is needed, 0.15 for the re-run; **cap 4 USD**. The billed run needs the owner's separate yes; the `qwen3:8b` control is optional and free.

## Risks / Trade-offs

- A request that mentions a future period legitimately (a target, a plan stored in the data) may now get a question. Mitigation: the rule says what stays the same (decision 3) and the question offers what the data can show, so the person is not stuck.
- More questions cost a round trip. Only requests for values that cannot exist are affected.
- A small model may over-apply the rule. The eval has other cases that must not drop (`crm-leads-per-month`, `crm-created-in-month`).

## Open questions

- For the owner: the wording of the question the model asks is left to the model; a fixed sentence is possible but would need its own check. Default: left to the model.
