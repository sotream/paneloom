## Why

`prompt-filter-mixed-metrics` asked for one rule in the shared system text: filter the column that names the kind of quantity with an `eq` filter. It was implemented in #358 and measured (`docs/eval-runs/prompt-filter-mixed-metrics.md`): on the five `infra-*` cases with `--no-category-values` it stayed at 0 of 25, as before, and on the 15 default cases it fell from 75/75 to 73/75 (`infra-top-3-cpu-hosts` 5/5 to 3/5 on `limit_at_most`). The change's own gate was "no case drops and the five cases improve"; neither held. #358 is closed.

A merged change is not edited, so this change records the outcome.

## What Changes

- `prompt-filter-mixed-metrics` is superseded: its rule is not implemented in `main` and will not be. Its `generation-prompt` requirement ("Filter a table that mixes quantities") is not applied to the living spec.
- The eval record is committed as `docs/eval-runs/prompt-filter-mixed-metrics.md`.
- No code, prompt, version or living-spec change. `promptVersions` stay as they are.

## Capabilities

None added or modified.

## Impact

Documentation only. The old change directory stays where it is; it is not archived because its tasks 1.1, 1.2, 2.1 and 3.1 were not done.

## Out of scope

- A different way to make the model filter a mixed-quantity column (the validator cannot know what was asked; a new prompt idea would be a new change with its own measurement).
