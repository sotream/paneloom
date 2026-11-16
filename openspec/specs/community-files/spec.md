# community-files Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: Policy and contribution files

The repository root SHALL have `SECURITY.md` (supported versions: the latest commit of `main` until the first release; how to report: GitHub private vulnerability reporting, never a public issue; what to include; what to expect: acknowledgement and fix targets stated as intentions, not guarantees; scope: what counts and what does not), `CONTRIBUTING.md` (how to build and run `pnpm check` and the integration tests, the OpenSpec flow for any change of behaviour, one commit per task, squash merge, no AI attribution lines in commits, exact dependency pins, the read-only rule for data sources, no telemetry, self-hosted assets), and `CODE_OF_CONDUCT.md` (expected and unacceptable behaviour, how to report through GitHub private reporting, consequences). They SHALL contain no email address and no phone number.

#### Scenario: Files exist

- **WHEN** the repository root is listed
- **THEN** the three files exist and each is longer than ten lines

#### Scenario: No contact data

- **WHEN** the three files are searched for `@` followed by a domain, and for phone number shapes
- **THEN** there is no match

#### Scenario: Reporting channel

- **WHEN** `SECURITY.md` is read
- **THEN** it names GitHub private vulnerability reporting and says not to open a public issue for a vulnerability

### Requirement: Templates

`.github/ISSUE_TEMPLATE/` SHALL have `bug.yml` and `feature.yml` (issue forms with required fields: for a bug the version or commit, what happened, what was expected, steps; for a feature the problem and the proposal) and `config.yml` with `blank_issues_enabled: false` and a contact link to the security policy. `.github/pull_request_template.md` SHALL list: the OpenSpec change it implements, `pnpm check` run, tests added, docs updated, no secrets, no AI attribution lines.

#### Scenario: Forms parse

- **WHEN** the three YAML files are parsed
- **THEN** each parses, the two forms have a `body` with required fields, and `config.yml` disables blank issues

#### Scenario: Pull request checklist

- **WHEN** `.github/pull_request_template.md` is read
- **THEN** it has a checkbox for each item above
