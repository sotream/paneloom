## Why

The eval case `crm-forecast-next-quarter` asks for something the data cannot hold: values of a future period. Declining (a question about what the data can show, or a failure) is the right result; a dashboard is a wrong one. With category values on (`default-samples-for-naming-columns`), `claude-haiku-5-5` builds a dashboard instead of declining in 5 of 5 runs (3 of 5 before; `docs/eval-runs/default-category-values`). The values of columns such as a stage or a source make a forecast look answerable, and the prompt has no rule that says a forecast is not.

## What Changes

- **Prompt** (`generate`, `repair`, `edit`, `edit-repair`, shared system text): when the request asks to forecast, predict or project values of a period that has not happened, or anything else the stored rows cannot contain, the model does not build a dashboard. Where the prompt allows a question, it replies with one clarification that offers what the data can show (the same measure over past periods); where it does not, nothing changes.
- Prompt versions go up by one.
- No change to the catalog, the validator, the dashboard version, the contract or the clarification format. The rule uses the clarification the contract already has.

## Capabilities

### Modified Capabilities

- `generation-prompt` (see `prompt-assumptions-and-polarity`): one more rule in the system text.

## Impact

- `packages/model/src/prompt.ts` (the rule and `promptVersions`), `packages/model/test/prompt.test.ts`, the version strings in model and evals tests, `docs/model.md` (version list), `CHANGELOG.md`.
- This is a prompt change, so it follows the gate of `docs/model.md`: a committed run record, no dropped case after the one re-run, a higher overall pass rate, no wording, table or column taken from the case where the problem was found, an example from a domain that no case uses, a new prompt version. The billed run needs the owner's separate yes.

## Out of scope

- A validator check that guesses a forecast (the request is free text; only the prompt can read it).
- The other cases that move by noise in the same record (`hd-sla-by-priority-unit`, `infra-what-changed`, `crm-created-in-month`).
- Any forecasting feature: Paneloom shows what the data holds.
