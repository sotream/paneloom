# threat-model Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: The threat model document

`docs/threat-model.md` SHALL describe the assets (source credentials, source data, the access token, stored dashboards, the audit log), the trust boundaries (browser to service, service to PostgreSQL sources, service to the model host, service to the internal store, the CSV sandbox), and a table of threats with the columns "Threat", "Control" and "Evidence". It SHALL contain a row for each of: hostile or invalid model output; prompt injection through data or schema; a write through a data source; SQL injection through widget queries; exposure of source credentials (storage, logs, DOM, errors); cross-site scripting through widget text; server-side request forgery through a source URL or the model host; a hostile CSV; guessing or timing attacks on the access token; use of a remote model without consent; denial through large results or slow queries; supply chain. Each "Evidence" cell SHALL name at least one repository path (a test file or a spec file) and every named path SHALL exist. The document SHALL have a section "Not covered" that lists the known gaps (no roles, no per-user limits, a single shared token, no rate limit) and refers to `docs/release-checklist.md`.

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has the three columns and a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved from the repository root
- **THEN** each path exists

#### Scenario: Gaps are stated

- **WHEN** the section "Not covered" is read
- **THEN** it names roles, per-user limits, the shared token and the missing rate limit
