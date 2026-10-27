## ADDED Requirements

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

`describeEgress(provider, options?)` SHALL return `{ provider: string, location: "local" | "remote", target: string, categories: { schema: true, request: true, samples: boolean } }`, where `provider` is `provider.id`, `location` and `target` come from `provider.egress`, `categories.samples` is `options.includeSamples === true`. `schema` and `request` are always sent. The function SHALL NOT call the provider.

#### Scenario: Defaults

- **WHEN** `describeEgress(scripted)` is called
- **THEN** the result is `{ provider: "scripted", location: "local", target: "scripted", categories: { schema: true, request: true, samples: false } }`

#### Scenario: With samples

- **WHEN** `describeEgress(scripted, { includeSamples: true })` is called
- **THEN** `categories.samples` is `true`

#### Scenario: Remote

- **GIVEN** a provider whose `egress` is `{ location: "remote", target: "api.example.com:443" }`
- **WHEN** `describeEgress` is called
- **THEN** `location` is `"remote"` and `target` is `"api.example.com:443"`
