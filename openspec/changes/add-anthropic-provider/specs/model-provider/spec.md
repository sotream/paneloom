## ADDED Requirements

### Requirement: Anthropic provider

The model package SHALL offer a provider with the id `anthropic`, selected by `MODEL_PROVIDER=anthropic`, that calls the Messages API through `@anthropic-ai/sdk` (`messages.create`) with the model `ANTHROPIC_MODEL`, `max_tokens` from `ANTHROPIC_MAX_TOKENS` and `output_config: { effort }` from `ANTHROPIC_EFFORT`. The system messages SHALL go to `system` as one text block with `cache_control: { type: "ephemeral" }`. The request SHALL NOT carry `temperature`, `top_p`, `thinking`, `seed` or an assistant prefill. The provider SHALL read only the `text` blocks of `content`, joined, and skip `thinking` blocks, and SHALL map `stop_reason` to `stop`, `length` or `other` and `usage` to token counts, adding `cache_read_input_tokens` and `cache_creation_input_tokens` when present. It SHALL report `capabilities` `{ streaming: false, jsonMode: false }` and set the SDK's `maxRetries` to 0. The pinned dependency SHALL be an exact version.

#### Scenario: A request

- **WHEN** a chat request with a system message and a user message is made with a fake `fetch`
- **THEN** one POST carries the model, `max_tokens` 16000, `output_config.effort` `low`, the system text with `cache_control`, the user message, and no `temperature`, `top_p`, `thinking` or assistant message

#### Scenario: Thinking blocks

- **WHEN** the answer holds a `thinking` block and then a `text` block
- **THEN** only the text is returned

#### Scenario: Temperature of the flow

- **WHEN** the flow asks for temperature 0.1
- **THEN** the request has no temperature field

### Requirement: Anthropic settings

`ANTHROPIC_MODEL` SHALL be required and validated as a model name. `ANTHROPIC_API_KEY` or the file named by `ANTHROPIC_API_KEY_FILE` SHALL be required, not both, with the validation of the other keys. `ANTHROPIC_EFFORT` SHALL be `low`, `medium` or `high` (default `low`), `ANTHROPIC_MAX_TOKENS` 1024 to 128000 (default 16000), `ANTHROPIC_TIMEOUT` 1 to 1800 seconds (default 120) and `ANTHROPIC_MIN_INTERVAL_MS` 0 to 600000 (default 0, the least time between the start of two calls of one process; the wait counts against the timeout). Any other provider SHALL refuse an `ANTHROPIC_*` variable. An invalid value SHALL fail the configuration with the variable's name and never its value.

#### Scenario: Missing model

- **WHEN** `MODEL_PROVIDER=anthropic` and `ANTHROPIC_MODEL` is not set
- **THEN** the configuration is invalid and the error names `ANTHROPIC_MODEL`

#### Scenario: Both key forms

- **WHEN** `ANTHROPIC_API_KEY` and `ANTHROPIC_API_KEY_FILE` are both set
- **THEN** the configuration is invalid and no value is printed

#### Scenario: Key from a file

- **WHEN** only `ANTHROPIC_API_KEY_FILE` is set to a readable file
- **THEN** its trimmed content is the key, sent as the credential and found nowhere else

#### Scenario: Another provider

- **WHEN** `MODEL_PROVIDER=ollama` and `ANTHROPIC_MODEL` is set
- **THEN** the configuration is invalid, as for any other provider's variable

### Requirement: Anthropic errors

The provider SHALL reject only with `ModelError`. `AuthenticationError` and `PermissionDeniedError` SHALL become `provider_http_error` with "The model server refused the key."; `RateLimitError` and a 5xx SHALL become the retryable `provider_http_error` as for the other providers; a timeout SHALL be `provider_timeout`, an abort `provider_cancelled`, `NotFoundError` `model_not_found`, a connection failure `provider_unreachable` and an answer without a text block `provider_bad_response`. `stop_reason` `refusal` SHALL be `provider_bad_response` with "The model declined to answer this request." and SHALL NOT be retried; `max_tokens` SHALL be `provider_bad_response` with the hint to raise `ANTHROPIC_MAX_TOKENS`. No message SHALL hold the key, a prompt, an answer or a response body.

#### Scenario: A refused key

- **WHEN** the API answers 401
- **THEN** the error is `provider_http_error` with "The model server refused the key." and neither the key nor the body is in it

#### Scenario: Refusal

- **WHEN** the answer has `stop_reason` `refusal`
- **THEN** the error says the model declined, and no repair call follows

#### Scenario: Cut off

- **WHEN** the answer has `stop_reason` `max_tokens`
- **THEN** the error is `provider_bad_response` and names `ANTHROPIC_MAX_TOKENS`

#### Scenario: Rate limit

- **WHEN** the API answers 429
- **THEN** the error is the retryable `provider_http_error`

#### Scenario: Unknown model

- **WHEN** the API answers 404
- **THEN** the error is `model_not_found`

### Requirement: Anthropic egress

The provider's egress SHALL be `{ location: "remote", target: "api.anthropic.com" }`. It SHALL need `MODEL_ALLOW_REMOTE=true`, and `describeEgress` and the Settings "where your data goes" view SHALL show it with the schema, the request and, only when the source has `includeSamples` on, samples.

#### Scenario: Remote needs consent

- **WHEN** `MODEL_ALLOW_REMOTE` is not `true`
- **THEN** the provider is refused, as every remote provider is

#### Scenario: Egress description

- **WHEN** `describeEgress` runs for the provider
- **THEN** it reports provider `anthropic`, location `remote` and target `api.anthropic.com`

### Requirement: Eval CLI

`paneloom-eval run --provider anthropic` SHALL build the provider from the `ANTHROPIC_*` variables and SHALL require `MODEL_ALLOW_REMOTE=true`. Its report SHALL hold token counts (with cache reads when present) and never a key, a prompt or an answer.

#### Scenario: Provider flag

- **WHEN** `paneloom-eval run --provider anthropic` runs without `ANTHROPIC_MODEL`
- **THEN** it exits 2 naming `ANTHROPIC_MODEL`
