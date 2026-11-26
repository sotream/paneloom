# model-provider Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: The provider interface

`ModelProvider` SHALL be an object with: `id` (string matching `^[a-z][a-z0-9_-]{0,31}$`), `capabilities` (`{ streaming: boolean, jsonMode: boolean }`), `egress` (`{ location: "local" | "remote", target: string }`), `chat(request, options?): Promise<ChatResponse>` and, optionally, `chatStream(request, options?): AsyncIterable<StreamEvent>`. `ChatRequest` SHALL be `{ messages: ChatMessage[], format: "json" | "text", temperature?: number, maxOutputTokens?: number, seed?: number }` with `ChatMessage` `{ role: "system" | "user" | "assistant", content: string }`. `ChatResponse` SHALL be `{ text: string, model: string, finishReason: "stop" | "length" | "other", usage?: { inputTokens?: number, outputTokens?: number } }`. `CallOptions` SHALL be `{ signal?: AbortSignal, timeoutMs?: number }`. `StreamEvent` SHALL be `{ type: "delta", text: string }` or `{ type: "done", model: string, finishReason: "stop" | "length" | "other", usage?: { inputTokens?: number, outputTokens?: number } }`; a stream ends with exactly one `done` event. `capabilities.streaming` SHALL be `true` if and only if `chatStream` exists. A provider SHALL reject only with `ModelError`.

#### Scenario: Shape of the Ollama provider

- **WHEN** `createOllamaProvider({ host: "http://127.0.0.1:11434", model: "m" })` is called
- **THEN** the result has `id` `"ollama"`, `capabilities` `{ streaming: true, jsonMode: true }`, `egress` `{ location: "local", target: "127.0.0.1:11434" }`, and the functions `chat` and `chatStream`

#### Scenario: Streaming flag matches

- **WHEN** a provider is checked by `createProviderRegistry().register` / `create`
- **THEN** a provider with `capabilities.streaming` `true` and no `chatStream` (or the reverse) is rejected with `invalid_config`

### Requirement: The scripted provider

`createScriptedProvider(options)` SHALL return a deterministic provider for tests and CI. `options` is `{ id?: string, model?: string, responses: (string | ((request: ChatRequest, options: CallOptions) => string | ChatResponse | Promise<string | ChatResponse>) | ModelError)[], onExhausted?: "error" | "repeat-last" }`. The provider has `id` `options.id ?? "scripted"`, `capabilities` `{ streaming: true, jsonMode: true }`, `egress` `{ location: "local", target: "scripted" }`. The n-th call of `chat` uses the n-th entry: a string becomes `{ text, model: options.model ?? "scripted-model", finishReason: "stop" }`; a function is called with the request and the `CallOptions` of the call (a returned string or `ChatResponse` is mapped as above); a `ModelError` entry is thrown. If the signal of `CallOptions` aborts while the entry is still pending, the call rejects with `provider_cancelled`. When the entries are used up it throws a `ModelError` of code `provider_bad_response` (`onExhausted` `"error"`, the default) or repeats the last entry (`"repeat-last"`). It SHALL record every request (`provider.calls`, an array of the `ChatRequest` objects, deep copies) and SHALL honour `CallOptions.signal` (an aborted signal rejects with `provider_cancelled` without consuming an entry). `chatStream` SHALL yield the text of the entry as `delta` events split into chunks of at most 16 characters, then one `done` event. `createScriptedProvider` SHALL throw `invalid_config` if `responses` is not an array.

#### Scenario: Responses in order

- **GIVEN** `responses` `["a", "b"]`
- **WHEN** `chat` is called three times
- **THEN** the first two return `text` `"a"` and `"b"` with `finishReason` `"stop"` and `model` `"scripted-model"`; the third rejects with `provider_bad_response`

#### Scenario: Repeat last

- **GIVEN** `responses` `["a"]` and `onExhausted` `"repeat-last"`
- **WHEN** `chat` is called twice
- **THEN** both return `"a"`

#### Scenario: Functions and errors

- **GIVEN** `responses` `[(r) => r.messages.length.toString(), new ModelError("provider_unreachable", "down")]`
- **WHEN** `chat` is called twice with one message
- **THEN** the first returns `"1"`; the second rejects with the given `ModelError`

#### Scenario: Calls are recorded as copies

- **WHEN** `chat` is called with a request and the request object is changed afterwards
- **THEN** `provider.calls[0]` still holds the original messages

#### Scenario: Abort

- **WHEN** `chat` is called with an already aborted signal
- **THEN** it rejects with `provider_cancelled`, `provider.calls` stays empty, and the next call still gets the first entry

#### Scenario: Stream

- **GIVEN** `responses` `["0123456789abcdefXYZ"]`
- **WHEN** `chatStream` is consumed
- **THEN** the events are `delta` `"0123456789abcdef"`, `delta` `"XYZ"`, `done` with `finishReason` `"stop"`

### Requirement: Egress

`describeEgress(provider, options?)` SHALL return `{ provider: string, location: "local" | "remote", target: string, categories: { schema: true, request: true, samples: boolean, categoryValues: boolean, qualitySignals: boolean } }`, where `provider` is `provider.id`, `location` and `target` come from `provider.egress`, `categories.samples` is `options.includeSamples === true`, `categories.categoryValues` is `options.categoryValues === true` and `categories.qualitySignals` is `options.qualitySignals === true` (row counts and data checks, `quality-signals`). `schema` and `request` are always sent. The function SHALL NOT call the provider. The table selection call (`table-selection`, prompt `select@2`) is part of the `schema` and `request` categories and adds none: it SHALL carry only the request text, the source key, table names, the names of visible (not hidden) columns, the names of the tables a relation points to, and counts of tables and of unlisted visible columns. It SHALL never carry a type, a sample, a category value, a distinct count, a row count, a data check, a constraint name or a key column, whatever `includeSamples`, `categoryValues` and `qualitySignals` are. `describeEgress` SHALL return the same value whether or not a call uses selection.

#### Scenario: Defaults

- **WHEN** `describeEgress(scripted)` is called
- **THEN** the result is `{ provider: "scripted", location: "local", target: "scripted", categories: { schema: true, request: true, samples: false, categoryValues: false, qualitySignals: false } }`

#### Scenario: With samples

- **WHEN** `describeEgress(scripted, { includeSamples: true })` is called
- **THEN** `categories.samples` is `true`

#### Scenario: With category values and data checks

- **WHEN** `describeEgress(scripted, { categoryValues: true, qualitySignals: true })` is called
- **THEN** `categories.categoryValues` and `categories.qualitySignals` are `true` and `categories.samples` is `false`

#### Scenario: Remote

- **GIVEN** a provider whose `egress` is `{ location: "remote", target: "api.example.com:443" }`
- **WHEN** `describeEgress` is called
- **THEN** `location` is `"remote"` and `target` is `"api.example.com:443"`

#### Scenario: The selection call sends names only

- **GIVEN** a schema that does not fit the prompt budget, whose columns carry samples, category values and data checks, with a hidden column `ssn`, and a scripted provider that records its requests
- **WHEN** `generateDashboard` runs with `includeSamples` `true`
- **THEN** the selection request (the one with `maxOutputTokens` `256`) contains no sample, no category value, no row count, no data-check key and not `ssn`, and `describeEgress(provider, { includeSamples: true, categoryValues: true, qualitySignals: true })` equals its value for a schema that fits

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
