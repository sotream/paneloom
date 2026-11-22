One pull request: this change as its first commit, then the code commits. No billed model run by the implementer. The pull request is not merged before the owner accepts a targeted eval of `crm-filter-by-lead-name`, `crm-lead-name-filter-only`, `hd-filter-by-ticket-number`, `hd-the-urgent-ones`, `crm-direction-average-deal` and `infra-direction-peak-cpu` (and whatever else the owner names).

## 1. Model

- [x] 1.1 `packages/model/src/prompt.ts`: the two lines of `model-prompt` "The prompt says when not to build a Filter", word for word, in place of the old filter-only lines.
- [x] 1.2 The four question-allowed version tables to 23 to 26 (chat 21 to 24); `PromptId` gains the 24 ids.
- [x] 1.3 `budgetChars` and `chatBudgetChars` 24 500.
- [x] 1.4 `packages/model/test/change-lines.ts`: swap the line back and map 23 to 26 (chat 21 to 24) back to 19 to 22 (chat 17 to 20) before the earlier undo; the recorded hashes pass unchanged.
- [x] 1.5 `clarify-prompt.test.ts` pins the new line once, after the forecast line, only where a question is allowed; tests that pin ids and the budget updated.

## 2. Evals

- [x] 2.1 `packages/evals/src/checks.ts`: scale bounds removed before the data-number test; unit tests in `set.test.ts` ("from 0 to 100" passes, "about 4500 leads" fails).
- [x] 2.2 `hd-the-urgent-ones` and `crm-direction-average-deal` as in `eval-harness` "Two cases accept what the prompt allows"; tests of both alternatives and of the three polarities.
- [x] 2.3 `hd-filter-by-ticket-number` with its scripted answer; case counts 106 / 93; the simple-tier guard lists it as added later; `tester-main-hashes.json` (the tester's file) gets the new hashes of the two changed case files.

## 3. Backend test

- [x] 3.1 `packages/backend/test/scripts.test.ts`: a 20 s timeout for the script-spawning tests, with a comment.

## 4. Docs

- [x] 4.1 `docs/model.md`: the new ids, the wording note, the budget and margins, the cases.

## 5. Measurement (the lead, with the owner's approval)

- [x] 5.1 A targeted billed eval on Sonnet and Opus; the record under `docs/eval-runs/filter-rule-and-case-fixes/`; the owner accepts it before merge. (Run 2026-11-22 on Haiku, Sonnet and Opus, 55/55 each, 1.10 USD; accepted by the owner 2026-11-22.)
