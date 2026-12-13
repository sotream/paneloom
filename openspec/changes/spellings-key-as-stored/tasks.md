## 1. Prompt

- [ ] 1.1 Change the key line in `packages/model/src/prompt.ts` to the words of `model-prompt`; the data line stays byte for byte.
- [ ] 1.2 Move the eight version tables to `generate` 171 to 178 and chat 173 to 180; add the ids to `PromptId`; extend the comment on the version tables.
- [ ] 1.3 Record the 56 hashes again, move the size and room bounds by the measured lengths (no text cut), update the word-for-word line test.
- [ ] 1.4 `docs/model.md`: what changed and why (#1051).
- [ ] 1.5 Offline eval run with the scripted provider passes; `pnpm -r typecheck` clean.

## 2. Measurement (orchestrator only, billed)

- [ ] 2.1 A/B ×20 against `main`: Sonnet `rules-no-assumption` and `crm-leads-per-month` (the case a counting word broke before), Haiku the eight `rules-*` cases ×5. Accept when Sonnet `rules-no-assumption` rises clearly above 1/5 and nothing drops.
- [ ] 2.2 One full run, Haiku and Sonnet, all tiers, `--repeat 5`; `paneloom-eval compare` against `value-rules-in-prompt/full-*` accepts every tier; every failed run gets a root cause in `docs/eval-runs/spellings-key-as-stored/README.md`.
