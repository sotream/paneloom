## 1. Prompt (`packages/model/src/prompt.ts`)

- [x] 1.1 `SIGNAL_RULES`: remove "price, amount paid" from the cannot-be-below-0 list, add the money sentence and the "no `hasNegative`, no filter" sentence.
- [x] 1.2 `ASK_RULES`: add two bases; limit the unit exception to fixed-factor units. Add the chat system message where it repeats these.
- [x] 1.3 `sharedRules`: add the low-confidence-on-mix line and the no-"all" line. No line names a seed table or column.
- [x] 1.4 Add the next version tables for all eight families as earlier prompt changes did; update `PromptId`, `packages/model/test/prompt-lines.ts` and the recorded hashes; raise a length bound if needed.

## 2. Evals (`packages/evals`)

- [x] 2.1 Add cases from a seed with negative amounts and a VAT flag (fictional data): total sales keeps returns; VAT mix asks. Add a helpdesk case: average first response time by channel has no filter on `first_response_minutes`. Add scripted answers; keep `hd-avg-resolution-time` passing.

## 3. Measure and document

- [x] 3.1 Ask the owner to start the billed run; then the full Haiku and Sonnet run, compare, and commit the record under `docs/eval-runs/`.
- [x] 3.2 Update `docs/model.md`.
- [x] 3.3 Run the `verify` skill and `pnpm -r typecheck`.
