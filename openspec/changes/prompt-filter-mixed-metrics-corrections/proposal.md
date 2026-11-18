## Why

The merged text of `prompt-filter-mixed-metrics` was written when `generate`, `repair`, `edit` and `edit-repair` were at version 2 and the baseline was `/tmp/eval-after4`. Three points are stale or unsettled now that the implementation is done. A merged change cannot be edited, so they are restated here.

1. **The version numbers.** The merged text says "`promptVersions` to 3" and "the four prompt versions move to 3". Today `promptVersions` is `{ generate: 6, repair: 6, edit: 6, "edit-repair": 6, chat: 4, "chat-repair": 4 }` and `joinPromptVersions` is `{ generate: 8, repair: 8, edit: 8, "edit-repair": 8, chat: 6, "chat-repair": 6 }` (fk-joins). The shared system text (`sharedRules`) is read by all six prompts of both families, so the rule changes the bytes of all twelve prompts and every one gets a new version. The numbers 7 (`generate`, `repair`, `edit`, `edit-repair`) and 5 (`chat`, `chat-repair`) were the first join prompts: they are in `docs/eval-runs/fk-joins/first/report.json`, stay in the `PromptId` type for old traces and must not name other bytes. So the new versions are the next unused ones: `generate`, `repair`, `edit` and `edit-repair` at 9 and `chat` and `chat-repair` at 7 for a schema without a usable relation, and 10 and 8 for a schema with one.
2. **The baseline.** `/tmp/eval-after4` is gone. The "before" is the current `main` (the prompts of the ids above, built from the commit the pull request branches from); the "after" is the pull request. Both are measured by the same command (see the tasks).
3. **The premise "the five `infra-*` cases improve".** The five cases failed 0 of 5 when the model was not shown the category values of a column. Since `default-category-values` the setting is on by default and the committed records show them at 5 of 5 (`docs/eval-runs/default-category-values/after`, `infra-samples/before`) and, on the latest prompts, `infra-avg-cpu-by-host`, `infra-cpu-over-time`, `infra-max-memory` and `infra-disk-table` 5 of 5 and `infra-filter-by-cluster` 4 of 5 (`docs/eval-runs/chat-panel/after`). A case at 5 of 5 cannot improve under the default setting. The setting under which the original failure exists is `--no-category-values`, where the rule is the only way for the model to know the value; the improvement is therefore measured there, and the default setting is measured for drops.

## What Changes

- `generation-prompt`: the version numbers of the twelve prompts (the two families), the source of the filter value, and the two measurements with their acceptance criteria.
- No change to the rule of the merged text: it is implemented as worded there ("a column naming the kind of quantity held in another column", the `eq` filter, neutral words `kind` and `amount`, a value from the schema's samples or values, else the value that matches the request's words).
- No change to the catalog, the validator, the dashboard version, the generated schemas or the egress settings.

## Capabilities

### Modified Capabilities

- `generation-prompt` (added by `prompt-filter-mixed-metrics`, not yet archived): the requirements below.

## Impact

- `packages/model/src/prompt.ts` (rule, `promptVersions`, `joinPromptVersions`), `packages/model/src/types.ts` (`PromptId`), the tests that pin ids and prompt text (`join-prompt.test.ts` hash table re-recorded on purpose: the rule changes the bytes, so it is not a regression), `docs/model.md`, `CHANGELOG.md`.
- The measured eval is the owner's step, with their key, Haiku-class only. The pull request lists the case ids and the commands.

## Out of scope

- Everything the merged proposal leaves out (a validator check, `crm-recent-leads`, turning sample values on).
- A run of all 89 cases: the rule touches a part of the text only (see the tasks for the set and why it is enough).
