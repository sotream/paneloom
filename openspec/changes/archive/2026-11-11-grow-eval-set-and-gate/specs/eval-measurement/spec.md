## ADDED Requirements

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

With `--current`, `compare` SHALL fail with exit 2 when the after report does not name the prompt versions of the built model package, or lacks a case id of the checkout.

#### Scenario: A report of an older prompt

- **WHEN** the after report lists `generate@1` and the code is at `generate@2`
- **THEN** the exit code is 2

### Requirement: Compare two models

With `--across-models`, `compare` SHALL require reports from different models on the same case ids, print the table with the model names as headings and the pass rates per category, and exit `0` without a verdict on drops.

#### Scenario: Two models

- **WHEN** two reports from different models are compared
- **THEN** the output lists both pass counts per case and the exit code is 0

#### Scenario: The same model twice

- **WHEN** both reports name the same model
- **THEN** the command exits 2

### Requirement: The eval gate

A pull request that changes `packages/model/src/prompt.ts` or `packages/model/src/catalog-description.ts` SHALL pass a CI job `eval-gate` that (a) requires the ticked eval line in the pull request description, (b) requires the pull request to add `before/report.json` and `after/report.json` of one directory under `docs/eval-runs/`, and (c) runs `paneloom-eval compare` on them with `--min-repeat 5 --require-gain --current` (and `--rerun` when a `rerun/report.json` is committed). The job SHALL NOT call a model, SHALL use no secret except the repository token, and SHALL run only for such pull requests. The pull request template SHALL carry the eval line.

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

## MODIFIED Requirements

### Requirement: Rule for changing the generate prompt

A change to the text of a prompt, or of the catalog description that the prompt carries, SHALL be accepted only with a committed run record under `docs/eval-runs/` that holds a measured baseline and a measured result on the same suite with `--repeat` of at least 5, produced by the manual procedure in `docs/model.md` and accepted by `paneloom-eval compare --min-repeat 5 --require-gain --current`; SHALL NOT lower the pass rate of any case and SHALL raise the overall rate; SHALL NOT contain a table or column name, a number or a wording taken from a dataset in which the problem was found; SHALL use an example only from a domain that no eval case uses; and SHALL be released as a new prompt version.

#### Scenario: A prompt change without a measurement

- **WHEN** a pull request changes the prompt text and carries no run record
- **THEN** `eval-gate` fails and the pull request is not merged
