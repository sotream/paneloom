## ADDED Requirements

### Requirement: The threat model names the controls of the security small batch

`docs/threat-model.md` SHALL say, in the row for a write through a data source, that a source whose role can change data (`roleWritable`) is refused when it is connected (and not re-checked for stored sources); in the row for denial through slow queries, that a stalled source cannot hold a run longer than `QUERY_TIMEOUT` plus 20 seconds and that the client gives up on a server that stops answering; in the row for use of a remote model, that an API key is never sent over plain http to a remote host; in the row for budgets, that the model token budget reserves before a call and fails closed (`503` `budget_unavailable`) while the source query budget fails open; and in the row for the supply chain, that the CI job token is a header of the clone and fetch commands only and that the release age and the Dependabot cooldown are written down and tested. The evidence cells SHALL name the test files.

#### Scenario: Rows

- **WHEN** `docs/threat-model.md` is read
- **THEN** each of the five statements is present and the named test files exist
