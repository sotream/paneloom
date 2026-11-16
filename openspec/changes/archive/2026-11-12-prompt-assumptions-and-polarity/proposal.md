## Why

The widget inspector shows "Assumptions" ("What the AI decided on its own. Check these first.") and a KPI "Direction" row, but no model writes either: `assumptions` and `polarity` exist in the contract and the prompt never asks for them (`packages/model/src/prompt.ts`). Every widget shows "The AI left no notes for this widget." and a KPI card shows its change as neutral. The designer wants the model to say what it assumed, and to be honest about direction: when it cannot tell whether a rise is good, the value is `neutral` and the direction is listed as an assumption, so the person checks it.

## What Changes

- **Prompt** (`generate`, `repair`, `edit`, `edit-repair`, shared system text): the model writes `assumptions`, at most 6 short sentences per widget, covering the metric definition, the period, what is excluded and the direction. For a `KpiCard` and for a `DataTable` `delta` column it sets `polarity`; when unsure it sets `neutral` and adds a direction assumption (for example "Direction unclear: a rise is not marked as good or bad.").
- **Eval first**: new checks and tagged cases so that a gain can be measured at all (no existing case looks at `assumptions` or `polarity`).
- Prompt versions go up by one.
- No change to the catalog, the validator, the dashboard version or the generated schemas. `assumptions` and `polarity` are already valid and optional.

## Capabilities

### New Capabilities

- `eval-checks`: the checks for assumptions and polarity and the cases that carry them.

### Modified Capabilities

- `generation-prompt`: the rules for `assumptions` and `polarity`.

## Impact

- `packages/evals` (checks, case tags, cases), `packages/model/src/prompt.ts` (rules, `promptVersions`), `packages/model/test/prompt.test.ts`, `docs/model.md`, `CHANGELOG.md`.
- This is a prompt change, so it follows the eval gate of `docs/model.md`: a committed run record (`docs/eval-runs/<slug>/{before,after}`), no dropped case after the one re-run, a higher overall pass rate, an example in the prompt only from a fourth domain (not CRM, infrastructure or helpdesk), a new prompt version, and the `Eval:` line of the pull request ticked. It MUST NOT be merged unmeasured.
- Order: after `prompt-filter-mixed-metrics` if that change is still open (both edit the same system text and bump the version); the `before` run is taken on the `main` the branch is cut from.

## Out of scope

- Polarity on `BarChart` (no visual definition; see `polish-widget-inspector`).
- Showing assumptions differently in the panel.
- Any use of assumptions by the validator (they are text for people; never trusted or obeyed).
