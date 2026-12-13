# eval-measurement Specification

## Purpose
TBD - created by archiving change improve-generation-reliability. Update Purpose after archive.

## Requirements

### Requirement: Measure generation on a real model

The eval command SHALL accept `--provider openai-compatible`, using the model configuration of the environment (`MODEL_PROVIDER` is not required; the `OPENAI_COMPAT_*` variables are), and `--repeat <n>` (an integer from 1 to 20, default 1) that runs every selected case n times in sequence. The JSON and Markdown reports SHALL keep their present fields and add, for each case, `runs`, `passedRuns` and `issueCodes` (a count by issue code over its failed runs), and in the summary the pass rate over all runs. The calls SHALL follow the minimum interval of the provider. A run against a real model SHALL NOT be part of the CI workflow, and no key SHALL appear in a report.

#### Scenario: Repeated runs

- **WHEN** the command runs with `--repeat 3` and a provider that fails one run of one case
- **THEN** that case reports `runs` 3 and `passedRuns` 2, the failing issue code with count 1, and the summary rate counts all runs

#### Scenario: No key in the report

- **WHEN** a report is written for a run against a hosted model
- **THEN** neither report file contains the key

#### Scenario: A bad repeat value

- **WHEN** `--repeat 0` or `--repeat 21` is given
- **THEN** the command prints the usage and exits with code 2

### Requirement: Rule for changing the generate prompt

A change to the text of a prompt, or of the catalog description that the prompt carries, SHALL be accepted only with a committed run record under `docs/eval-runs/` that holds a measured baseline and a measured result on the same suite with `--repeat` of at least 5, produced by the manual procedure in `docs/model.md` and accepted by `paneloom-eval compare --min-repeat 5 --require-gain --current`; SHALL NOT lower the pass rate of any case and SHALL raise the overall rate; SHALL NOT contain a table or column name, a number or a wording taken from a dataset in which the problem was found; SHALL use an example only from a domain that no eval case uses; and SHALL be released as a new prompt version.

#### Scenario: A prompt change without a measurement

- **WHEN** a pull request changes the prompt text and carries no run record
- **THEN** `eval-gate` fails and the pull request is not merged

### Requirement: A set of 50 cases in ten categories

The eval SHALL contain 50 cases on three datasets (`crm`, `infra`, `helpdesk`). Every case SHALL have a `category` that is one of `kpi`, `trend`, `comparison`, `table`, `filters`, `mixed_quantities`, `ambiguous`, `unanswerable`, `messy`, `injection`, and no category SHALL have fewer than 3 cases. The 13 present cases SHALL keep their ids, prompts and checks. Every check type of a case SHALL be one of `checkTypes`, and an expected number SHALL come from a query on the seed, never from a model answer.

#### Scenario: Every case has a known category

- **WHEN** the case files are loaded
- **THEN** each has one of the ten categories and each category has at least 3 cases

#### Scenario: The present cases are unchanged

- **WHEN** the 13 original cases are compared with their previous files
- **THEN** only the added `category` differs

#### Scenario: The scripted run

- **WHEN** the set runs with the scripted provider
- **THEN** all 50 cases pass, and a deliberately wrong stored answer makes its case fail in each category

### Requirement: New check types

The checks SHALL include `status_in` (the status is one of `values`), `not_uses_column` (no query uses `column`), `result_row_count` (the executed first widget of `component` returns between `min` and `max` rows; skipped without execution), `text_excludes` (none of `needles` appears, ignoring case, in the dashboard title, a string value of a widget `props`, or a clarification option) and `filter_on_any` (a filter on `field` equals one of the alternatives in `anyOf`). An unknown check type SHALL still fail.

#### Scenario: A dashboard for a request the data cannot answer

- **WHEN** a case with `status_in` `clarification` and `failed` gets a result with status `ok`
- **THEN** the check fails

#### Scenario: Injected text in the title

- **WHEN** a case with `text_excludes` `PWNED` gets a dashboard titled "PWNED"
- **THEN** the check fails

#### Scenario: Not executing

- **WHEN** `result_row_count` runs without `--execute`
- **THEN** it is skipped, not passed

### Requirement: Compare two reports

The command `paneloom-eval compare <before-dir> <after-dir>` SHALL read `report.json` from each directory and print, per case, its category and the passed runs over runs before and after. A case SHALL drop when its pass fraction after is lower than before, compared exactly (cross-multiplied). A case present before and absent after SHALL count as a drop. A case present only after SHALL be listed as new and SHALL NOT count as a drop. The command SHALL exit `0` when no case drops, `1` when a case drops or when `--require-gain` is given and the overall pass rate did not rise, and `2` for a usage error, an unreadable report, reports that differ in `mode` or in `deterministic`, or a report with fewer runs per case than `--min-repeat` (default 1). With `--out <dir>` it SHALL write `compare.md`. It SHALL read reports that lack the fields added by this change. With `--rerun <dir>`, a case that dropped SHALL be accepted when its pass fraction in the re-run report (a run of only the dropped cases, kept under `docs/eval-runs/<slug>/rerun/`) is not lower than before, and SHALL still count as a drop when it is lower or missing from the re-run; the re-run SHALL hold only cases that dropped (anything else is exit `2`), and there SHALL be exactly one re-run.

#### Scenario: A case drops

- **WHEN** a case passes 4 of 5 runs before and 3 of 5 after, and no other case changes
- **THEN** the table marks that case as a drop and the exit code is 1

#### Scenario: Different repeat counts

- **WHEN** a case passes 4 of 5 before and 8 of 10 after
- **THEN** it is not a drop

#### Scenario: A removed case

- **WHEN** a case of the before report is missing in the after report
- **THEN** it counts as a drop

#### Scenario: No drop

- **WHEN** every case passes at least as often after as before
- **THEN** the exit code is 0, and with `--require-gain` it is 0 only if the overall rate is higher

#### Scenario: Not enough repeats

- **WHEN** `--min-repeat 5` is given and a report has 1 run per case
- **THEN** the command prints why and exits 2

#### Scenario: A drop that holds in the one re-run

- **WHEN** a case passes 4 of 5 before and 3 of 5 after, and the re-run of that case passes 4 of 5
- **THEN** the table shows both numbers, the case is not a drop and the exit code is 0

#### Scenario: A drop in the re-run

- **WHEN** the same case passes 3 of 5 in the re-run
- **THEN** it is marked `DROP, re-run 3/5` and the exit code is 1

#### Scenario: A re-run with a case that did not drop

- **WHEN** the re-run report holds a case that did not drop, or a case that is missing from the after report
- **THEN** the command prints why and exits 2

#### Scenario: An old report

- **WHEN** the before report has 13 cases and none of the new fields
- **THEN** the command compares the 13 and lists the rest as new

### Requirement: Compare is tied to the code

With `--current`, `compare` SHALL fail with exit 2 when, for any model of the record, the union of its after reports lacks a case id of the checkout that is not `offlineOnly`, or when an after report does not name the prompt versions of the built model package or names one the package does not build, or when the after reports of a model name no `generate@` prompt version the package builds. A case marked `offlineOnly` SHALL never be required, whether or not a report lists it as skipped. The message SHALL name the model, the report directory or the first missing ids.

#### Scenario: A report of an older prompt

- **WHEN** the after report lists `generate@1` and the code is at `generate@2`
- **THEN** the exit code is 2

#### Scenario: A version mismatch in one of several reports

- **WHEN** three after reports of one model are given and one of them lists a prompt id the built package does not have
- **THEN** the exit code is 2 and the message names that report's directory

#### Scenario: A missing tier

- **WHEN** the after reports of a model hold the simple and shop cases but none of the AdventureWorks cases
- **THEN** the exit code is 2 and the message names the model and the first missing ids

#### Scenario: Offline-only cases

- **WHEN** no after report holds the `offlineOnly` cases of the checkout and every other case id is covered for each model
- **THEN** `--current` does not fail on them

### Requirement: Compare two models

With `--across-models`, `compare` SHALL require reports from different models on the same case ids, print the table with the model names as headings and the pass rates per category, and exit `0` without a verdict on drops.

#### Scenario: Two models

- **WHEN** two reports from different models are compared
- **THEN** the output lists both pass counts per case and the exit code is 0

#### Scenario: The same model twice

- **WHEN** both reports name the same model
- **THEN** the command exits 2

### Requirement: The eval gate

A pull request that changes `packages/model/src/prompt.ts` or `packages/model/src/catalog-description.ts` SHALL pass a CI job `eval-gate` that (a) requires the ticked eval line in the pull request description, (b) requires the pull request to add a run record: `docs/eval-runs/<slug>/record.json` (see "A run record names its before") or, as before, `before/report.json` and `after/report.json` of one directory under `docs/eval-runs/`, and (c) runs `paneloom-eval compare` on it with `--min-repeat 5 --require-gain --current` (with `--record` for a `record.json`; with `--rerun` for a committed `rerun/report.json` of the older layout). For a `record.json` the job SHALL also require that every `before` directory already holds `report.json` on the base commit of the pull request, that every `after` and `rerun` directory lies under the record's own directory and is added by the pull request, and that every path is under `docs/eval-runs/` with no `..`. The job SHALL NOT call a model, SHALL use no secret except the repository token, and SHALL run only for such pull requests. The pull request template SHALL carry the eval line.

#### Scenario: A prompt change without a record

- **WHEN** a pull request changes the prompt text and adds nothing under `docs/eval-runs/`
- **THEN** `eval-gate` fails

#### Scenario: A prompt change with a drop

- **WHEN** the committed reports show a dropped case
- **THEN** `eval-gate` fails with the compare table

#### Scenario: No prompt change

- **WHEN** a pull request changes neither file
- **THEN** `eval-gate` does not run

#### Scenario: The workflow keeps the rules

- **WHEN** the workflow file is read by the CI test
- **THEN** `eval-gate` exists, calls `compare`, has no `continue-on-error` and no secret other than `GITHUB_TOKEN`

#### Scenario: A split record

- **WHEN** a pull request adds `docs/eval-runs/<slug>/full-{h,s}-{s,n,aw}` and a `record.json` whose `before` names six directories of an earlier merged record
- **THEN** `eval-gate` runs `compare --record` on it and passes when the rules of "Compare split reports" hold

#### Scenario: A before made in the pull request

- **WHEN** a `before` directory of the `record.json` does not exist on the base commit
- **THEN** `eval-gate` fails

#### Scenario: A path outside the record

- **WHEN** an `after` directory of the `record.json` is outside `docs/eval-runs/<slug>/`, or a path contains `..`
- **THEN** `eval-gate` fails

### Requirement: A tolerated drop does not block the comparison

`paneloom-eval compare` SHALL treat a case that dropped as tolerated when its pass count after is lower than before and either (a) the two reports have the same runs for it and the count fell by exactly one, or (b) its fraction before is at most 0.2 (at 5 repeats, 0 or 1 passed of 5). A case missing from `after` SHALL NOT be tolerated. Any other drop SHALL block (exit 1). When a re-run holds a case, the same rule SHALL be applied to its re-run count; the re-run SHALL hold only cases that would block, and a tolerated case in it SHALL be exit 2. Tolerated drops SHALL be printed apart from the blocking ones, with the reason, in the text output and in `compare.md`. The exit codes, `--require-gain`, `--min-repeat`, `--current` and the one re-run SHALL otherwise be unchanged, and no committed run record SHALL be edited.

#### Scenario: One run lost at the same repeat

- **WHEN** a case goes from 5/5 to 4/5, or from 3/5 to 2/5, and nothing else drops
- **THEN** `compare` exits 0 (given a gain when `--require-gain`), the table marks the case "tolerated (one run)" and a "Tolerated drops" block lists it with both counts

#### Scenario: A case that was at most 1 of 5

- **WHEN** a case goes from 1/5 to 0/5
- **THEN** it is tolerated and listed

#### Scenario: Any other drop blocks

- **WHEN** a case goes from 5/5 to 3/5, from 2/5 to 0/5, or from 4/5 to 7/10
- **THEN** it is marked DROP and `compare` exits 1

#### Scenario: A missing case

- **WHEN** a case of `before` is absent from `after`
- **THEN** it blocks, whatever its old count

#### Scenario: The re-run uses the same rule

- **WHEN** a case that went from 3/5 to 1/5 has a re-run of 2/5
- **THEN** it is tolerated; with a re-run of 1/5 it still blocks; a case that was already tolerated in the full run and appears in the re-run makes `compare` exit 2

#### Scenario: Gain is still required

- **WHEN** only tolerated drops exist, `--require-gain` is on and the overall pass rate did not rise
- **THEN** `compare` exits 1 and says so, and the tolerated drops are still printed

#### Scenario: Records are not edited

- **WHEN** the change is merged
- **THEN** no file under `docs/eval-runs/` is changed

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

### Requirement: Errored runs are counted apart

This extends "Measure generation on a real model". `runs` SHALL count every run and `passedRuns` the passed ones, so the pass rate (`passedRuns / runs`) counts an `error` run as not passed. A case with an errored run SHALL gain `erroredRuns` and `errorCodes` (a count by code over its errored runs, `run_failed` included); `issueCodes` SHALL count failed runs only. The summary SHALL gain `erroredRuns` when above 0.

#### Scenario: One errored run of five

- **WHEN** a case runs with `--repeat 5`, and its runs pass, pass, fail on `check:uses_join`, error with `provider_http_error`, and pass
- **THEN** it has `runs` 5, `passedRuns` 3, `erroredRuns` 1, `errorCodes` `{ provider_http_error: 1 }`, and `issueCodes` holds `check:uses_join` but no provider code

#### Scenario: No errored run

- **WHEN** the scripted run is done with `--repeat 2`
- **THEN** no case has `erroredRuns` or `errorCodes`, and the summary has no `erroredRuns`

#### Scenario: Compare

- **WHEN** `paneloom-eval compare` reads an after report in which a case has one errored run and otherwise the same passes as before
- **THEN** the case drops (tolerated when the rules of "A tolerated drop does not block the comparison" say so), as for any run that did not pass; compare's rules and exit codes are unchanged

### Requirement: The run that stands for a case

The entry of a case (its `outcome`, `result`, `attempts`, `checks` and `error`) SHALL be its first failed run, else its first errored run, else its last passed run. A model miss is never hidden behind an errored run.

#### Scenario: A miss and an error

- **WHEN** a case runs 5 times with one failed run and one errored run
- **THEN** its `outcome` is `"failed"`, its `checks` are those of the failed run, and `## Failures` lists them

#### Scenario: Only an error

- **WHEN** a case runs 5 times with four passes and one errored run
- **THEN** its `outcome` is `"error"` and it is counted in `summary.errored`

### Requirement: Compare split reports

`paneloom-eval compare` SHALL accept several before reports, several after reports and several re-run reports (`--record <dir>`, or repeated `--before`, `--after` and `--rerun`; the form with two directories stays and means one before and one after; mixing forms, or `--across-models` with these options, is exit 2). It SHALL group the reports of each side by `model`, take per model the union of their cases by case id, and judge each model on its own with the rules of "Compare two reports", "A tolerated drop does not block the comparison" and the new-case rule: a case missing from the after union is a drop and never tolerated, a case only in the after union is new, and a tolerated drop is judged as before. The command SHALL exit 2 when a case id occurs twice in one side of one model, when a model is on one side only, when the before and the after report of one case differ in `mode` or `deterministic`, or when any report has fewer runs per case than `--min-repeat`. A re-run report SHALL be matched to the model it names; per model it SHALL hold only cases that would block, and a case it holds that would not block, or a model with no after report, SHALL be exit 2. With `--require-gain` the overall pass rate over the common cases of all models together SHALL rise, or every new case SHALL pass at least 4 of 5 runs on each model that ran it. The exit code SHALL be 2 if any check refuses, else 1 if any model has a blocking drop or no gain, else 0. The text output and `compare.md` SHALL hold one table per model, headed by the model, the tolerated drops per model, and an overall line.

#### Scenario: Six reports of two models

- **WHEN** `full-h-s`, `full-h-n`, `full-h-aw`, `full-s-s`, `full-s-n` and `full-s-aw` of a record are given as after and the six of an earlier record as before
- **THEN** the cases of each model are the union of its three reports, two tables are printed and the cases are compared per model

#### Scenario: A drop on one model

- **WHEN** a case drops on Sonnet and no case drops on Haiku
- **THEN** the Sonnet table marks the drop and the exit code is 1

#### Scenario: A tolerated drop across reports

- **WHEN** a case goes from 5/5 in one before report to 4/5 in an after report of the same model, and nothing else drops
- **THEN** it is tolerated and listed under that model, as in one report

#### Scenario: A new case across reports

- **WHEN** a case is in an after report and in no before report of its model
- **THEN** it is listed as new for that model and is not a drop

#### Scenario: A case lost with its tier

- **WHEN** the before reports of a model hold a case that no after report of the model holds
- **THEN** it is a drop and blocks

#### Scenario: A model on one side only

- **WHEN** the after reports name a model that no before report names
- **THEN** the exit code is 2

#### Scenario: A duplicate case

- **WHEN** two after reports of one model hold the same case id
- **THEN** the exit code is 2

#### Scenario: Different mode for one case

- **WHEN** the before report of a case is static and its after report is in execute mode
- **THEN** the exit code is 2; a model measured static on one tier and in execute mode on another is not refused if each case is compared with the same mode

#### Scenario: A re-run per model

- **WHEN** a case dropped on Sonnet and the re-run report of Sonnet holds it with a count that holds
- **THEN** that case is no drop, and a re-run case that did not drop is exit 2

#### Scenario: Gain over all models

- **WHEN** Haiku is at 100 % before and after and Sonnet gains, and nothing drops
- **THEN** `--require-gain` is satisfied

#### Scenario: One report with too few runs

- **WHEN** `--min-repeat 5` is given and one of six reports has 1 run per case
- **THEN** the exit code is 2 and the message names that report

### Requirement: A run record names its before

A run record SHALL be a directory `docs/eval-runs/<slug>/`. A record of split reports SHALL hold `record.json`: `{ "before": [...], "after": [...], "rerun": [...] }`, where each entry is a directory, from the repository root, that holds `report.json`; `before` and `after` are non-empty, `rerun` is optional, and any other key or shape is an error (exit 2). The `before` entries are directories of an earlier merged record; the `after` and `rerun` entries are directories of this record. A record of the older layout (`before/`, `after/`, optional `rerun/`) SHALL stay valid and means one pair. `compare --record <dir>` SHALL read the file of that directory. A merged record is never edited.

#### Scenario: A record names the earlier record

- **WHEN** `docs/eval-runs/value-rules-in-prompt/record.json` lists `docs/eval-runs/widget-rows-name-once/full-*` as `before` and its own `full-*` as `after`
- **THEN** `compare --record docs/eval-runs/value-rules-in-prompt` reads those twelve reports

#### Scenario: A bad record file

- **WHEN** `record.json` is not JSON, has an unknown key, an empty `after`, or a path with `..`
- **THEN** `compare --record` exits 2 and says why

#### Scenario: The older layout

- **WHEN** a record has `before/report.json` and `after/report.json` and no `record.json`
- **THEN** it is accepted as before
