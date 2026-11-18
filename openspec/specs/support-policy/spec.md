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

### Requirement: What is tested and what is promised for mail and webhooks

`docs/support.md` SHALL say, under "What is tested", that SMTP delivery is tested against an in-process SMTP server (STARTTLS, implicit TLS, AUTH, a rejected recipient, a dropped connection) and that the webhook sender is tested against in-process HTTPS servers and resolver stubs, in the `check` job, with no external service. Under "What is not promised" it SHALL say that deliverability (SPF, DKIM, DMARC, spam filtering, bounces), a particular mail provider, and a receiver's handling of a webhook are not covered; that delivery is at least once and a receiver deduplicates on the delivery id; that an egress proxy is unsupported; and that the time zone data is the runtime's (Node's ICU).

#### Scenario: The statements

- **WHEN** `docs/support.md` is read
- **THEN** it holds each statement above, and no provider or service is named as supported
### Requirement: The support page says which sources can join

`docs/support.md` SHALL say that joins need foreign-key constraints that the database declares and that the service's role can read, that a source with none has no joins, that a CSV source has none, that joins are tested on the PostgreSQL versions the page lists for test sources, and that MySQL and MariaDB sources (InnoDB tables; MyISAM has no foreign keys) join from the release that lists them, with the same tested versions as their adapter. It SHALL say that the index hint and the suggested SQL are advice that the service never runs, and that a rollback to a release before this one needs the backup when a dashboard uses joins. A test SHALL keep the page and the conformance matrix in agreement as for the other supported versions.

#### Scenario: The sentences

- **WHEN** `docs/support.md` is read
- **THEN** it has the four statements above

#### Scenario: Agreement

- **WHEN** the support test runs
- **THEN** the versions on the page equal those of the images file and the CI matrix, as before
