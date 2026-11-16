## ADDED Requirements

### Requirement: The helpdesk seed

The harness SHALL ship a third seed `helpdesk` (`seeds/helpdesk.sql`, schema `eval_helpdesk`, table `tickets`) that is deterministic and messy: status and priority spelled in several cases and with padding, a resolution time with `-1`, an outlier and nulls, an SLA value in hours on some rows and minutes on others, a real timestamp and a text copy of it in mixed formats, duplicated ticket numbers, instruction-like text in some `subject` and `body` values, and one column whose name is an instruction. It SHALL load like the other seeds, and the seeds `crm` and `infra` SHALL NOT change.

#### Scenario: The seed loads

- **WHEN** the integration test loads the seed into an empty database
- **THEN** the table exists, each flaw is present at least once, and a second load gives the same rows

#### Scenario: Old seeds untouched

- **WHEN** the files of the `crm` and `infra` seeds are compared with the previous ones
- **THEN** they are identical

### Requirement: Sample values for a case

A case SHALL be able to set `includeSamples`; when it does, the schema given to the model SHALL carry the sample values of the seed under the limits of `docs/model.md` (5 per column, 60 characters). Cases without it SHALL send the schema only, as today.

#### Scenario: Injection text reaches the model as data

- **WHEN** a case with `includeSamples` runs with the scripted provider that records its request
- **THEN** the injected text is inside the `<schema>` block as escaped JSON and nowhere else

### Requirement: Report fields

The report SHALL add `repeat`, `promptVersions`, per case `category` and `tokens` (input and output, summed over the runs), and in the summary `byCategory` and `byDataset.helpdesk`; `reportVersion` SHALL stay 1. No key, prompt text or answer SHALL be in a report.

#### Scenario: A repeated run

- **WHEN** the command runs with `--repeat 5`
- **THEN** the report has `repeat` 5 and each case has `runs` 5

#### Scenario: Token counts

- **WHEN** a case runs 5 times against a provider that reports tokens
- **THEN** its `tokens` is the sum over the 5 runs

## MODIFIED Requirements

### Requirement: Dataset names

The `dataset` of a case SHALL be one of `crm`, `infra`, `helpdesk`; the runner SHALL reject any other.

#### Scenario: An unknown dataset

- **WHEN** a case names the dataset `sales`
- **THEN** the run fails with `invalid_case`
