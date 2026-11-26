## ADDED Requirements

### Requirement: A paused job is recorded

This requirement extends "Changes of access are recorded" of `per-resource-access` and the living `audit-log`. When the scheduler pauses a job because its creator no longer has the access that `resource-access` requires, it SHALL write one entry of the existing kind `job` whose `text` is exactly `Paused job <kind>: access_lost`, `<kind>` being `alert` or `report`. The text SHALL NOT hold a group, an email address, a principal id, a grant, a level or a name of the creator. The entry SHALL carry what the existing `job` entries of the scheduler carry and nothing about the creator beyond that. One pause SHALL write one entry (a job that is already disabled is not claimed, so it writes none). A `409 access_lost` answer of `POST .../test` SHALL write no entry.

#### Scenario: The sentence

- **GIVEN** a report on a restricted dashboard whose creator's grant was deleted
- **WHEN** its next fire is claimed
- **THEN** one `job` entry with the text `Paused job report: access_lost` exists, and no other entry for the pause

#### Scenario: Nothing personal

- **GIVEN** an alert created by a person with groups `finance` and `ops`, paused for `access_lost`
- **WHEN** the audit is read as an admin
- **THEN** the entry's text contains no group name, no email address and no id of a person or a token

#### Scenario: A refused test writes nothing

- **WHEN** `POST /alerts/{id}/test` answers `409 access_lost`
- **THEN** the audit has no new row
