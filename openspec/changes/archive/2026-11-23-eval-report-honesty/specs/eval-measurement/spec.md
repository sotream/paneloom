## ADDED Requirements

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
