# prompt-filter-mixed-metrics eval record: superseded

One measured comparison of the mixed-quantities filter rule, run by the owner's lead, never by an agent. The rule did not improve the case it was written for and regressed a case that passed before, so it was dropped: the pull request (#358) is closed and the rule is not in `main`. No report files are committed: only the counts below were kept.

## What was measured

`claude-haiku-5-5`, `--repeat 5`, the prompt text of `main` at `e12ea3a` (before) against branch `1d6f3be` of #358 (after).

| Set | Cases | Setting | Before | After | Note |
| --- | --- | --- | ---: | ---: | --- |
| A | 15 cases | default (category values on) | 75/75 | 73/75 | `infra-top-3-cpu-hosts` fell from 5/5 to 3/5, failing `limit_at_most`. A drop of two runs is not tolerated by the rule in `docs/model.md`. |
| B | the 5 `infra-*` cases (`infra-avg-cpu-by-host`, `infra-cpu-over-time`, `infra-max-memory`, `infra-disk-table`, `infra-filter-by-cluster`) | `--no-category-values` | 0/25 | 0/25 | The `filter_on` check was missing in every run, before and after. |

Cost of the two sets together: about 1.09 USD at Haiku-class rates (the lead's figure).

## The rule

One line added to `sharedRules` in `packages/model/src/prompt.ts`, so it was in the system text of all six prompts. It said: when a table has a column that names the kind of quantity held in another column (the text used a `kind` column next to an `amount` column) and the request is about one quantity, the query must filter the naming column to that quantity with an `eq` filter, using a value from the schema's samples or values for that column, else the value that matches the words of the request; one library example (`holdings`, `kind` of `books` or `dvds`). It added about 800 characters to every system text and moved the prompts to `generate@9` and `chat@7` (`@10` and `@8` for a source with relations). The validator, the catalog and the schemas were not changed.

## Verdict

Superseded. Set B is the measurement the rule existed for: the model still did not add the `eq` filter when it was not shown the category values, so the rule had no effect there. Set A is the guard against drops: it lost two runs on one case. A rule that does not help where it was meant to and costs a case elsewhere is not merged. The default setting (category values on) already shows the model the values of `metric`, and the five `infra-*` cases pass 4 or 5 of 5 there on `main` (`docs/eval-runs/default-category-values/after`, `docs/eval-runs/chat-panel/after`), so there is no failing case left for a prompt rule to fix.

The OpenSpec change `prompt-filter-mixed-metrics` (approved, never implemented in `main`) is superseded by `prompt-filter-mixed-metrics-superseded`. Its `generation-prompt` requirement was never applied to the living spec and is not to be. A correcting change `prompt-filter-mixed-metrics-corrections` existed only on the closed branch and is not in `main`.
