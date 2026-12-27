## Why

The model drops returns from sales totals because the prompt lists "price, amount paid" among columns that cannot be below 0, adds amounts with and without VAT without asking, and writes "over all invoices" for a filtered query (https://github.com/sotream/paneloom/issues/1259, rules 1, 3, 4 and part of 7).

## What Changes

- Negative money amounts stay unless the person asks to leave them out.
- Two bases (VAT in or not, two currencies) get a question; if built anyway, low confidence with that reason.
- No "all <rows>" sentence for a filtered query.
- No cleaning filter on a column that lists no negative values.

**Model prompt text changes**: a billed eval run is required (full Haiku and Sonnet, about 6 USD on past runs) and all prompt versions move. No database migration, no API change.

## Capabilities

### New Capabilities

### Modified Capabilities

- `model-prompt`: the data-check rule, the ask rule and the wording rule.

## Impact

`packages/model/src/prompt.ts`, prompt text tests in `packages/model/test`, `packages/evals` cases, `docs/model.md`, `docs/eval-runs/`. Does not touch `run-extras.ts`.
