## ADDED Requirements

### Requirement: An HTTP error carries its status

Every `provider_http_error` raised by the Ollama, OpenAI-compatible and Anthropic providers SHALL carry `details.status`, the integer HTTP status of the answer (401, 403, 429, 5xx and any other non-2xx that is not a `model_not_found`). `details` SHALL hold nothing else from the response: no body, header or URL.

#### Scenario: Rate limit

- **WHEN** the server answers 429 with a body that holds the text `secret-body` and the request used the key `test-key`
- **THEN** the error is `provider_http_error` with `details` equal to `{ status: 429 }`, and `JSON.stringify(error)` holds neither `secret-body` nor `test-key`

#### Scenario: Refused key and server fault

- **WHEN** the server answers 401, and in another call 503
- **THEN** the errors have `details.status` 401 and 503, with the messages they have today

#### Scenario: The SDK path

- **WHEN** the Anthropic SDK raises a `RateLimitError` (429) or an error with status 529
- **THEN** the `ModelError` is `provider_http_error` with `details.status` 429 and 529
