## ADDED Requirements

### Requirement: The threat model covers per-resource access

This requirement extends the living `threat-model`. `docs/threat-model.md` SHALL have a row for each of: an IDOR on an id route; a listing endpoint; the relations metadata and the schema of a hidden source; distinct and filter values; version history and the chat thread; the export; alert and report payloads and recipients, including a job that outlives its creator's grant; escalation through grants; an oracle in the order of checks; a stale session; cross-resource inference (`sourceId`, source name, counts); a restricted source exposed through an open dashboard; `GET /settings`, which is accepted in writing and said so in "Not covered" (`redactColumns` is global and a `table.column` entry names a table). Each row SHALL name its control and a test file that reproduces it. "Not covered" SHALL state that a change of group membership at the provider takes effect at the next sign-in, that a job created through a group grant keeps running until the grant is deleted, and that a server-side session cannot be ended. The sentence that everyone who can sign in sees every dashboard SHALL be replaced by the statement of what `open` and `restricted` mean.

#### Scenario: Every row has a test

- **WHEN** the rows of this requirement are read
- **THEN** each names an existing test file, and the test names the threat

#### Scenario: The gaps are stated

- **WHEN** "Not covered" is read
- **THEN** it holds the three statements above
