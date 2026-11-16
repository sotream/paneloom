## Why

Two gaps found in review with the designer.

1. A widget the model marks as low confidence (below 0.6) is shown with the badge "Low confidence", but nothing forces the model to say why. The shell's `low_confidence` state is meant to "show the body and the assumption"; with no assumption the badge has nothing to point at.
2. The direction line in Assumptions is model text. It can be missing, worded differently each time, or stale: after a person changes the direction with the Direction control, the sentence the model wrote still says the old thing. The direction already lives in a field (`props.polarity`); the line should come from the field.

## What Changes

- **Validator** (`@paneloom/catalog`): one exported constant `LOW_CONFIDENCE` (0.6), used by the frontend instead of its own literal. A new opt-in check, used only for model output, makes a widget with `confidence` below `LOW_CONFIDENCE` and no assumptions invalid, with one new issue code. `Filter` widgets are exempt. The invalid widget goes through the existing repair path.
- **Assumptions list** (frontend, Query tab) and **Copy for AI** (backend): a line generated from `props.polarity` for a `KpiCard`, and one line per `delta` column for a `DataTable`. The Direction control stays the way to change a `KpiCard` direction; the generated line has no "Change" button.
- **Prompt** (`generate`, `repair`, `edit`, `edit-repair`, shared system text): the model stops writing the direction in `assumptions`. New prompt version.
- Old stored dashboards are not migrated. One legacy sentence is hidden (see design).

## Capabilities

### Modified Capabilities

- `dashboard-validation` (new here as a spec name; the rule is an addition to the validator contract): the low-confidence rule.
- `widget-assumptions`: the generated direction line and the Query tab.
- `generation-prompt` (see `prompt-assumptions-and-polarity`): the direction leaves the assumptions rule.
- `copy-for-ai`: the generated line is in the copied text.

## Impact

- `packages/catalog` (`LOW_CONFIDENCE`, `issues.ts`, `validate.ts`, a `direction` helper next to `describe-query.ts`, `docs/catalog.md`), `packages/model` (`generate.ts`, `edit.ts` pass the option; `prompt.ts`, `promptVersions`), `packages/backend/src/copy.ts`, `packages/frontend` (`canvas/index.tsx`, `canvas/query-tab.tsx`, `messages.ts`), scripted eval files that carry the old sentence, tests, `docs/model.md` (version list), `CHANGELOG.md`.
- The prompt part follows the gate of `docs/model.md`: a committed run record, no dropped case after the one re-run, a higher overall pass rate, no wording taken from a case, an example from a fourth domain, a new prompt version. The billed run needs the owner's separate yes (cap 4 USD).

## Out of scope

- A per-column direction control for `delta` columns of a `DataTable`.
- Changing `props.polarity` rules, or giving `BarChart` a polarity (it has none, correctly).
- The dashboard filter (a `Filter` widget's choice) in Query details: only the widget's own query is described, as today.
- A migration of stored dashboards.
