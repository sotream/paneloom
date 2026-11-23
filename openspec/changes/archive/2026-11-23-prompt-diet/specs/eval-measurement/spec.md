## ADDED Requirements

### Requirement: Accepting a prompt that only gets shorter

This requirement extends "Rule for changing the generate prompt" for a change that rewrites the prompt text to say the same rules in fewer characters and adds no rule (`prompt-diet`). For such a change, "SHALL raise the overall rate" SHALL be replaced by the acceptance below; every other part of that rule (a committed run record, `--repeat` of at least 5, no wording from a dataset, examples only from domains no case uses, new prompt versions) SHALL apply.

The record SHALL hold a full run of every case on each of `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5`: the `simple` tier in static mode and the `erp` and `enterprise` cases in execute mode (the offline-only cases skipped there, as `docs/model.md` says), `--provider anthropic`, `GENERATE_ATTEMPTS=1`, `--repeat 5`, `--debug-raw`, defaults otherwise. It SHALL be accepted only when:

1. No case that passed 5 of 5 on a model in the latest committed record of that model (`docs/eval-runs/prompt-rules-mixed-value-and-entities/`, `docs/eval-runs/filter-rule-and-case-fixes/`, `docs/eval-runs/table-selection/rerun/`, the newest one where a case appears in more than one) passes fewer than 5 of 5 on that model. The tolerance of `paneloom-eval compare` for one lost run does not apply to these cases.
2. A case with no committed record on a model passes at least 4 of 5 on it.
3. Every failed run of every case is read from `--debug-raw` and its root cause is written into the record: which line of the new text, if any, it traces to, and whether the same miss is known from an earlier record. A miss with a cause in the new text is not accepted by a rerun; it needs a wording fix and a new targeted run, in the same change.
4. `paneloom-eval compare --min-repeat 5` (without `--require-gain`) of the full Haiku run against the latest full Haiku record on `main` reports no blocking drop.

The record SHALL also give, per model, the summed input, output and cache-read tokens against those of the latest records for the same cases, so the saving is measured and not only estimated.

#### Scenario: A 5 of 5 case drops by one run

- **GIVEN** `crm-filter-by-lead-name` passed 5 of 5 on Sonnet in `filter-rule-and-case-fixes`
- **WHEN** the run of the shortened prompt passes it 4 of 5 on Sonnet
- **THEN** the change is not accepted until the miss has a root cause in the record and, if the cause is in the new text, a wording fix with a new targeted run

#### Scenario: No gain is needed

- **WHEN** every case keeps its pass count and the overall rate stays at 100 %
- **THEN** the change is accepted, although the overall rate did not rise
