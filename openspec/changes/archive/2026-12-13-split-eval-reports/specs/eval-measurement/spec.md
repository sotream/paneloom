## MODIFIED Requirements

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

## ADDED Requirements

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
