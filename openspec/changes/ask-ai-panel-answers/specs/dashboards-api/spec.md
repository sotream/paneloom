## ADDED Requirements

### Requirement: A removal records the version that applied it

`PUT /api/v1/dashboards/:id` MAY carry `appliesMessageId`, the id of a `propose_remove` message of that dashboard's conversation. When it is present and the save succeeds, the server SHALL store the new version number as the `version` of that message, in the same transaction, and `GET /api/v1/dashboards/{id}/chat` SHALL return it as it does for an answer with changes. Without it the save is the ordinary one.

#### Scenario: A removal applied

- **WHEN** `PUT` carries `appliesMessageId` of a `propose_remove` message and `baseVersion` 7, and succeeds
- **THEN** the new version is 8, and `GET` of the chat returns the message with `version` 8

### Requirement: A bad appliesMessageId is refused

An `appliesMessageId` of a message that does not exist on the dashboard, that is not a `propose_remove` message, or that already has a `version` SHALL be `400` `invalid_request` and store nothing. A save that fails (`409` `version_conflict`, `422`) SHALL leave the message unchanged.

#### Scenario: Not a proposal

- **WHEN** `appliesMessageId` names a message of outcome `changes`, or one that already has a `version`
- **THEN** the answer is `400` `invalid_request` and no version is stored

#### Scenario: A conflict

- **WHEN** the save answers `409` `version_conflict`
- **THEN** the message still has no `version`
