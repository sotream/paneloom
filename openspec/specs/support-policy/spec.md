# support-policy Specification

## Purpose
TBD - created by archiving change add-release-hardening. Update Purpose after archive.

## Requirements

### Requirement: A support policy document

`docs/support.md` SHALL state what is supported before the first release (the latest commit of `main` only), what is not promised (response times, release cadence, long-term branches, support for modified builds and for unlisted identity providers), how fixes reach users (a fix lands on `main`; after a first release the owner decides branches), where to ask a question and where to report a vulnerability, and which versions of Node, PostgreSQL and the container base the tests cover. It SHALL contain no email address and no phone number.

#### Scenario: Links

- **WHEN** `SECURITY.md` and `docs/README.md` are read
- **THEN** both link to `docs/support.md`, and the link resolves

#### Scenario: Statements match the repository

- **WHEN** `docs/support.md` names the PostgreSQL major version and the Node major version
- **THEN** they equal the versions in `deploy/compose.yaml`, the CI file and `.nvmrc`

#### Scenario: No contact data

- **WHEN** `docs/support.md` is searched for an email address or a phone number shape
- **THEN** there is no match
