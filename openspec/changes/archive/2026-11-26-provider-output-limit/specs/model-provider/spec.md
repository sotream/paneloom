## MODIFIED Requirements

### Requirement: An HTTP error carries its status

Every `provider_http_error` raised by the Ollama, OpenAI-compatible and Anthropic providers SHALL carry `details.status`, the integer HTTP status of the answer (401, 403, 429, 5xx and any other non-2xx that is not a `model_not_found`). For a non-2xx answer other than 401 and 403, the OpenAI-compatible provider SHALL read the body under its error-body cap (64 KiB), parse it as JSON and, when `error.code` is a string that matches `^[a-z0-9_.-]{1,64}$` and does not contain the configured key, SHALL also set `details.providerCode` to that string, unchanged. A body that is not JSON, is over the cap, cannot be read, or has no such `error.code` SHALL give no `providerCode` and the same `provider_http_error` with its status. The bodies of 401 and 403 SHALL stay unread. `details` SHALL hold nothing else from the response: no message, `failed_generation`, other body field, header or URL.

#### Scenario: Rate limit

- **WHEN** the server answers 429 with a body that holds the text `secret-body` and the request used the key `test-key`
- **THEN** the error is `provider_http_error` with `details` equal to `{ status: 429 }`, and `JSON.stringify(error)` holds neither `secret-body` nor `test-key`

#### Scenario: Refused key and server fault

- **WHEN** the server answers 401, and in another call 503
- **THEN** the errors have `details.status` 401 and 503, with the messages they have today

#### Scenario: The SDK path

- **WHEN** the Anthropic SDK raises a `RateLimitError` (429) or an error with status 529
- **THEN** the `ModelError` is `provider_http_error` with `details.status` 429 and 529

#### Scenario: A token limit reached in JSON mode

- **WHEN** the OpenAI-compatible server answers 400 with `{"error":{"message":"max completion tokens reached secret-body","type":"invalid_request_error","code":"json_validate_failed","failed_generation":"{\"version\":1 secret-gen"}}`
- **THEN** the error is `provider_http_error` with the message "The model server answered with an error status." and `details` equal to `{ status: 400, providerCode: "json_validate_failed" }`, and `JSON.stringify(error)` holds neither `secret-body` nor `secret-gen`

#### Scenario: A rate limit with a code

- **WHEN** the server answers 429 with `{"error":{"message":"Rate limit reached","type":"tokens","code":"rate_limit_exceeded"}}`
- **THEN** `details` is `{ status: 429, providerCode: "rate_limit_exceeded" }`

#### Scenario: A code that does not fit the shape

- **WHEN** the server answers 400 with an `error.code` of `Bad Request`, of 65 characters, of `a/b`, a number, or a lowercase string that contains the configured key
- **THEN** `details` is `{ status: 400 }` and `JSON.stringify(error)` does not hold the value

#### Scenario: A body that is not a code

- **WHEN** the server answers 500 with an HTML page, answers 400 with a body over 64 KiB, or answers 400 with `{"error":"bad"}`
- **THEN** each error is `provider_http_error` with `details` `{ status: <the status> }`, never `response_too_large`

#### Scenario: A refused key keeps its body unread

- **WHEN** the server answers 401 with `{"error":{"code":"invalid_api_key"}}`
- **THEN** `details` is `{ status: 401 }`

#### Scenario: A 404 that does not name the model

- **WHEN** the server answers 404 with `{"error":{"code":"unknown_url","message":"no route"}}`
- **THEN** the error is `provider_http_error` with `details` `{ status: 404, providerCode: "unknown_url" }`; a 404 whose body names the model is still `model_not_found`

## ADDED Requirements

### Requirement: The output limit of the OpenAI-compatible provider

This requirement extends "OpenAI-compatible provider" and "Limits and errors". `OPENAI_COMPAT_MAX_TOKENS` SHALL be an integer from 256 to 131072, unset by default; an empty value counts as unset, as for every variable of the configuration. When it is set, the provider SHALL send it as `max_tokens` on every call, in place of the request's `maxOutputTokens`; when it is not set, `max_tokens` SHALL be the request's `maxOutputTokens`, as before. Another provider SHALL refuse the variable, and an invalid value SHALL fail the configuration with its name and never its value.

#### Scenario: The limit of the request

- **GIVEN** `OPENAI_COMPAT_MAX_TOKENS` is not set
- **WHEN** a chat request with `maxOutputTokens` 3072 is made, and then one with 256
- **THEN** the bodies carry `max_tokens` 3072 and 256

#### Scenario: The configured limit

- **GIVEN** `OPENAI_COMPAT_MAX_TOKENS=8192`
- **WHEN** a chat request with `maxOutputTokens` 3072 is made, and then one with 256
- **THEN** both bodies carry `max_tokens` 8192

#### Scenario: Limit out of range

- **WHEN** `OPENAI_COMPAT_MAX_TOKENS` is `255`, `131073` or `8k`
- **THEN** the configuration is invalid, the error names `OPENAI_COMPAT_MAX_TOKENS` and does not hold the value

#### Scenario: An empty limit is unset

- **GIVEN** `OPENAI_COMPAT_MAX_TOKENS` is empty
- **WHEN** a chat request with `maxOutputTokens` 3072 is made
- **THEN** the configuration is valid and the body carries `max_tokens` 3072

#### Scenario: Limit with another provider

- **WHEN** `MODEL_PROVIDER=ollama` and `OPENAI_COMPAT_MAX_TOKENS=8192`
- **THEN** the configuration is invalid and the error names `OPENAI_COMPAT_MAX_TOKENS`
