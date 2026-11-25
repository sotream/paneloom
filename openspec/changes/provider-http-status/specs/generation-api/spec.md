## ADDED Requirements

### Requirement: The API answer carries the HTTP status

This requirement extends the generate and chat routes. When a failed answer has `error.code` `provider_http_error`, `error.status` SHALL be the integer HTTP status of the provider's answer, and nothing else of the provider's response SHALL be in the answer. For any other code the field SHALL be absent.

#### Scenario: Generate with a quota

- **GIVEN** a fake model server that answers 429
- **WHEN** `POST /api/v1/generate` runs
- **THEN** the status is `200`, `status` is `"failed"`, `error` is `{ code: "provider_http_error", message, status: 429 }`, and the answer holds no response body, header or key

#### Scenario: Chat with a refused key

- **GIVEN** a fake model server that answers 401
- **WHEN** a chat turn runs
- **THEN** the failed answer has `error.status` `401`

#### Scenario: Another code

- **WHEN** the provider is unreachable
- **THEN** `error` has no `status` key
