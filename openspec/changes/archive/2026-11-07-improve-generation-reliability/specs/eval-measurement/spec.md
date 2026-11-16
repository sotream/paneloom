## ADDED Requirements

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

A change to the text of the `generate@1` prompt SHALL be accepted only with a measured baseline and a measured result on the same eval suite with `--repeat` of at least 5 in the same pull request, SHALL NOT lower the pass rate of any case and SHALL raise the overall rate, SHALL NOT contain a table or column name, a number or a wording taken from the dataset in which the problem was found, SHALL use an example only from a domain that no eval case uses, and SHALL be released as a new prompt version.

#### Scenario: A prompt change without a measurement

- **WHEN** a pull request changes the prompt text and carries no before and after pass rates
- **THEN** it does not meet this requirement and is not merged
