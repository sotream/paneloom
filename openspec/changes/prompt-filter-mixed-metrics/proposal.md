## Why

The measured eval of `docs/model.md` shows five cases that fail in every run, before and after the BarChart and DataTable contract: `infra-avg-cpu-by-host`, `infra-cpu-over-time`, `infra-max-memory`, `infra-disk-table` and `infra-filter-by-cluster` (0 of 5 each, 25 failed runs of the 29 that fail in the last run, 36 of 65 passed). All five fail the check `filter_on`.

The `infra` table `metrics` keeps several quantities in one column: `metric` holds `cpu_percent`, `memory_percent` or `disk_percent` and `value` holds the number. A request such as "highest memory usage" needs `metric = memory_percent`. The model aggregates `value` over every metric instead, so the widget shows a number that mixes memory with CPU and disk. Nothing in the validator can catch it, because the query is valid.

## What Changes

- One rule in the system prompt: when a table has a column that names the kind of quantity of another column (a "metric", "kind" or "type" column next to a "value" column) and the request is about one quantity, the query MUST filter that column to that quantity with an `eq` filter, using a value that appears in the schema's sample or value list for that column.
- The prompts are `generate@3`, `repair@3`, `edit@3` and `edit-repair@3` (the system text is shared).
- No change to the catalog, the validator, the dashboard version or the generated schemas.

## Capabilities

### Modified Capabilities

- `generation-prompt`: the rule for a table that mixes quantities.

## Impact

- `packages/model/src/prompt.ts` (rule and `promptVersions`), tests in `packages/model/test/prompt.test.ts`, `CHANGELOG.md`, `docs/model.md` (the version list).
- This change must not be merged before the measured before and after eval (at least 5 repeats) shows no case that drops, and the five `infra-*` cases improve. The owner runs it with their key.

## Out of scope

- A validator check that guesses a missing filter (the query is valid; only the prompt can know what was asked).
- The `crm-recent-leads` case (a separate weakness).
- Sample values in the schema sent to the model: whether the model sees the values of `metric` is the existing setting; this change does not turn it on.
