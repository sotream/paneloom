## MODIFIED Requirements

### Requirement: The API answer carries the HTTP status

This requirement extends the generate and chat routes. When a failed answer has `error.code` `provider_http_error`, `error.status` SHALL be the integer HTTP status of the provider's answer and, when the provider recorded one, `error.providerCode` SHALL be its short error code (a string matching `^[a-z0-9_.-]{1,64}$`); nothing else of the provider's response SHALL be in the answer. For any other code both fields SHALL be absent. The chat panel SHALL choose the text of a failed turn by `error.status` ("Model failure texts by cause" of `chat-panel`); the API itself is unchanged.

#### Scenario: Generate with a quota

- **GIVEN** a fake model server that answers 429
- **WHEN** `POST /api/v1/generate` runs
- **THEN** the status is `200`, `status` is `"failed"`, `error` is `{ code: "provider_http_error", message, status: 429 }`, and the answer holds no response body, header or key

#### Scenario: Generate with a token limit

- **GIVEN** a fake OpenAI-compatible server that answers 400 with `{"error":{"message":"secret-body","code":"json_validate_failed","failed_generation":"secret-gen"}}`
- **WHEN** `POST /api/v1/generate` runs
- **THEN** `error` is `{ code: "provider_http_error", message, status: 400, providerCode: "json_validate_failed" }` and the answer holds neither `secret-body` nor `secret-gen`

#### Scenario: Chat with a refused key

- **GIVEN** a fake model server that answers 401
- **WHEN** a chat turn runs
- **THEN** the failed answer has `error.status` `401` and no `providerCode`

#### Scenario: Another code

- **WHEN** the provider is unreachable
- **THEN** `error` has neither a `status` nor a `providerCode` key
