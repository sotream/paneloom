## Why

Reading the answers of the four weak cases on Haiku showed that two of them reject correct answers:

1. `crm-created-in-month` ("How many leads were created in February 2026?") allows only `gte` or `gt` on `created_at`. The model also writes `between "2026-02-01" and "2026-02-28"` (which compiles half-open since `fix-period-end-on-timestamps`) or `between` with `T00:00:00` and `T23:59:59`. All are correct for the seed.
2. `infra-top-3-cpu-hosts` ("Which three hosts have the highest average CPU?") requires a `DataTable`. The model always builds a `BarChart` (average of `value`, metric `cpu_percent`, descending). A bar chart of the top three is a fair answer.

A case that fails a correct answer measures the case, not the model.

## What Changes

- `crm-created-in-month`: `filter_on_any` also allows `between` on `created_at`. In static mode the value cannot be checked, so `result_scalar` (48) still guards it in execute mode.
- The checks `has_component`, `limit_at_most` and `result_values` accept `component` as a string or an array of components (any of them). The case-file validation in `cases.ts` accepts and checks that form. `infra-top-3-cpu-hosts` uses `["DataTable", "BarChart"]` and keeps `limit_at_most` n=3, because in 2 of 5 runs the model used limit 6, a real error the case must still catch.
- No prompt change and no change to a committed run record. The next owner run is the new baseline.

## Capabilities

### Modified Capabilities

- `eval-checks` (see `prompt-assumptions-and-polarity`): the `component` field of three checks.

## Impact

- `packages/evals/src/checks.ts`, `packages/evals/src/cases.ts`, `packages/evals/cases/crm-created-in-month.json`, `packages/evals/cases/infra-top-3-cpu-hosts.json`, tests in `packages/evals/test`, `docs/model.md` (the check list), `CHANGELOG.md`.
- Eval-only: no prompt text, no catalog text, so the eval gate does not apply; the committed records under `docs/eval-runs/` are not touched, and the next owner run is the new baseline.

## Out of scope

- Loosening any other case; accepting a limit above 3 for the top-three case.
