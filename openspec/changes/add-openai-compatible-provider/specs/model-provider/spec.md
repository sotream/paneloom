## ADDED Requirements

### Requirement: OpenAI-compatible provider

The model package SHALL offer a provider with the id `openai-compatible`, selected by `MODEL_PROVIDER=openai-compatible`, that calls `POST <OPENAI_COMPAT_BASE_URL>/chat/completions` with the model `OPENAI_COMPAT_MODEL`, the messages of the request, `temperature`, `max_tokens` from `maxOutputTokens` and, for the format `json`, `response_format` `{"type":"json_object"}`. It SHALL read the answer from `choices[0].message.content`, map `finish_reason` to `stop`, `length` or `other`, and map `usage` token counts. It SHALL report `capabilities` `{ streaming: false, jsonMode: true }` and the egress `local` for a loopback host or a single-label name and `remote` otherwise, with the host as target. A remote provider SHALL need `MODEL_ALLOW_REMOTE=true`, as every remote provider does.

#### Scenario: A dashboard request

- **WHEN** the provider is configured with a base URL, a model and a key, and a chat request with the format `json` is made
- **THEN** one POST to `<base>/chat/completions` carries `Authorization: Bearer <key>`, the model, the messages and the JSON response format, and the text of the first choice is returned

#### Scenario: Remote needs consent

- **WHEN** the base URL host is not local and `MODEL_ALLOW_REMOTE` is not `true`
- **THEN** the provider is refused, as a remote Ollama is

#### Scenario: Plain http to a remote host

- **WHEN** the base URL is `http://` and its host is not local
- **THEN** the configuration is invalid and the error names `OPENAI_COMPAT_BASE_URL`

### Requirement: Key handling

The key SHALL come from `OPENAI_COMPAT_API_KEY` or from the file named by `OPENAI_COMPAT_API_KEY_FILE`, not from both, with the validation of the Ollama key. It SHALL be sent only as the bearer credential to the configured base URL, SHALL NOT be followed by a redirect, and SHALL NOT appear in a log line, an error message, a trace or a response.

#### Scenario: A refused key

- **WHEN** the server answers 401 or 403
- **THEN** the error is `provider_http_error` with the message "The model server refused the key." and neither the key nor the response body is in it

#### Scenario: Both forms set

- **WHEN** `OPENAI_COMPAT_API_KEY` and `OPENAI_COMPAT_API_KEY_FILE` are both set
- **THEN** the configuration is invalid and no value is printed

### Requirement: Limits and errors

A call SHALL stop after `OPENAI_COMPAT_TIMEOUT` seconds (default 120, 1 to 1800) with `provider_timeout`. `OPENAI_COMPAT_MIN_INTERVAL_MS` (default 0, 0 to 600000) SHALL be the least time between the start of two calls of one process; a call waits for its turn and the wait counts against its timeout. A network failure SHALL be `provider_unreachable`, a non-2xx status `provider_http_error`, a 404 naming the model `model_not_found`, an answer that is not JSON or has no content `provider_bad_response`, and an answer over the size cap `response_too_large`. A redirect SHALL be refused.

#### Scenario: Spacing

- **WHEN** the interval is 6000 ms and two calls start together
- **THEN** the second request is sent at least 6000 ms after the first

#### Scenario: Timeout while waiting

- **WHEN** the wait for the interval alone exceeds the timeout
- **THEN** the call fails with `provider_timeout` and no request is sent
