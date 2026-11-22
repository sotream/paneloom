# ollama-client Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: Environment loader

`loadModelConfig(env, options?)` SHALL be a pure function (apart from reading secret files through `options.readFile`, default `fs.readFileSync(path, "utf8")`) over an object of strings (`env`, default `process.env`), and SHALL return `{ ok: true, config }` or `{ ok: false, errors }`. `config` is `{ provider: "ollama", allowRemote: boolean, ollama: { host: string, model: string, timeoutMs: number, numCtx: number, apiKey?: string } }`; `errors` is a non-empty array of `{ variable: string, message: string }`. The variables are:

| Variable | Default | Valid values |
| --- | --- | --- |
| `MODEL_PROVIDER` | `ollama` | exactly `ollama` |
| `MODEL_ALLOW_REMOTE` | `false` | exactly `true` or `false` |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | an `http` or `https` URL without user name, password, query or fragment; a path is allowed; one trailing `/` is removed |
| `OLLAMA_MODEL` | `llama3.1:8b` | 1 to 200 characters, no whitespace, no control characters |
| `OLLAMA_TIMEOUT` | `120` | integer seconds from 1 to 1800, decimal digits only; `timeoutMs` is that times 1000 |
| `OLLAMA_NUM_CTX` | `16384` | integer from 1024 to 131072, decimal digits only |
| `OLLAMA_API_KEY` (secret) | none | 1 to 4096 characters, no whitespace |

A variable set to the empty string SHALL count as unset. Unknown variables SHALL be ignored. `OLLAMA_API_KEY` SHALL also be accepted as `OLLAMA_API_KEY_FILE`, the path of a file whose contents (surrounding whitespace removed) are the value; setting both non-empty, or a file that is missing, unreadable, a directory or empty, SHALL be an error naming `OLLAMA_API_KEY` (and the path, never the contents). All problems SHALL be reported in one result. No error message SHALL contain the value of the secret or the contents of its file. `formatConfigErrors(errors)` SHALL return the text `paneloom: invalid configuration` followed by one line `  <variable>: <message>` per error, joined with line feeds, without a trailing line feed.

#### Scenario: Defaults

- **WHEN** `loadModelConfig({})` is called
- **THEN** the result is `{ ok: true, config: { provider: "ollama", allowRemote: false, ollama: { host: "http://127.0.0.1:11434", model: "llama3.1:8b", timeoutMs: 120000, numCtx: 16384 } } }` (no `apiKey` key)

#### Scenario: Values

- **WHEN** `loadModelConfig` is called with `OLLAMA_HOST` `https://ollama.example.com/base/`, `OLLAMA_MODEL` `qwen2.5:7b`, `OLLAMA_TIMEOUT` `30`, `OLLAMA_NUM_CTX` `4096`, `MODEL_ALLOW_REMOTE` `true`, `OLLAMA_API_KEY` `k-canary`
- **THEN** `config.ollama` is `{ host: "https://ollama.example.com/base", model: "qwen2.5:7b", timeoutMs: 30000, numCtx: 4096, apiKey: "k-canary" }` and `allowRemote` is `true`

#### Scenario: Empty means unset

- **WHEN** `OLLAMA_HOST`, `OLLAMA_MODEL`, `OLLAMA_API_KEY` are all `""`
- **THEN** the defaults apply and there is no `apiKey`

#### Scenario: Invalid values

- **WHEN** `loadModelConfig` is called with, one case each: `MODEL_PROVIDER` `openai`; `MODEL_ALLOW_REMOTE` `yes`; `OLLAMA_HOST` `ftp://h`, `not a url`, `http://u:p@h:1`, `http://h/?x=1`, `http://h/#f`; `OLLAMA_MODEL` `a b`; `OLLAMA_TIMEOUT` `0`, `1801`, `abc`, `1.5`; `OLLAMA_NUM_CTX` `1023`, `131073`; `OLLAMA_API_KEY` `has space`
- **THEN** every case returns `ok: false` with an error whose `variable` is the offending variable

#### Scenario: Boundaries

- **WHEN** `OLLAMA_TIMEOUT` is `1` or `1800`, `OLLAMA_NUM_CTX` is `1024` or `131072`
- **THEN** the result is `ok: true`

#### Scenario: All problems at once

- **WHEN** `MODEL_PROVIDER` is `x`, `OLLAMA_TIMEOUT` is `0` and `OLLAMA_NUM_CTX` is `5`
- **THEN** `errors` has three entries, one per variable, and `formatConfigErrors(errors)` is `paneloom: invalid configuration\n  MODEL_PROVIDER: <text>\n  OLLAMA_TIMEOUT: <text>\n  OLLAMA_NUM_CTX: <text>`

#### Scenario: Secret from a file

- **GIVEN** `OLLAMA_API_KEY_FILE` `/run/secrets/key` and `readFile` returning `"k-file-canary\r\n"`
- **WHEN** `loadModelConfig` is called
- **THEN** `config.ollama.apiKey` is `"k-file-canary"`

#### Scenario: Both forms, unreadable file, empty file

- **WHEN** both `OLLAMA_API_KEY` and `OLLAMA_API_KEY_FILE` are set; when `readFile` throws; when it returns `"  \n"`
- **THEN** each result has an error with `variable` `OLLAMA_API_KEY`; the first mentions `OLLAMA_API_KEY_FILE`; the second contains the path

#### Scenario: No secret in errors

- **GIVEN** `OLLAMA_API_KEY` `has space k-canary-2`, and, separately, a file with the contents `bad key k-canary-3`
- **WHEN** `loadModelConfig` and `formatConfigErrors` are called
- **THEN** no error message and no formatted text contains `k-canary-2` or `k-canary-3`

### Requirement: Creating the provider

`createOllamaProvider(config)` SHALL accept `{ host, model, timeoutMs?, numCtx?, apiKey? }` (`timeoutMs` default 120000, `numCtx` default 16384) validated like the environment (host as above, model, `timeoutMs` an integer from 1000 to 1800000, `numCtx` from 1024 to 131072, `apiKey`), and SHALL throw a `ModelError` of code `invalid_config` for anything else, including unknown keys. It SHALL make no network connection until `chat`, `chatStream` or `checkHealth` is called. Its `egress.target` is `host:port` of the URL (the default port of the scheme when none is given), and `egress.location` is `"local"` if the host name is `localhost`, an IPv4 address in `127.0.0.0/8`, `::1`, or a single label without dots; otherwise `"remote"`.

#### Scenario: Invalid configuration

- **WHEN** `createOllamaProvider` is called with `{}`, `{ host: "ftp://h", model: "m" }`, `{ host: FAKE, model: "" }`, `{ host: FAKE, model: "m", timeoutMs: 10 }`, `{ host: FAKE, model: "m", extra: 1 }`
- **THEN** each call throws a `ModelError` of code `invalid_config`

#### Scenario: No traffic on creation

- **WHEN** a provider is created for `FAKE`
- **THEN** the fake server has recorded no request and no connection

#### Scenario: Egress classification

- **WHEN** providers are created for `http://localhost:11434`, `http://127.0.0.5`, `http://[::1]:11434`, `http://ollama:11434`, `http://10.0.0.5:11434`, `https://ollama.example.com`, `http://192.168.1.2`
- **THEN** the locations are `local`, `local`, `local`, `local`, `remote`, `remote`, `remote`, and the targets are `localhost:11434`, `127.0.0.5:80`, `[::1]:11434`, `ollama:11434`, `10.0.0.5:11434`, `ollama.example.com:443`, `192.168.1.2:80`

### Requirement: The chat request

`chat(request, options?)` SHALL send exactly one HTTP request: `POST <host>/api/chat` (the host's path, if any, is kept as prefix) with the headers `content-type: application/json`, `accept: application/json`, `user-agent: paneloom-model/1` and, only when an API key is configured, `authorization: Bearer <key>`, and no other custom header and no cookie. The JSON body SHALL be `{ "model": <model>, "messages": <the messages>, "stream": false, "options": { "num_ctx": <numCtx>, ... } }`, with `"format": "json"` added when `request.format` is `"json"`, `options.temperature` when `request.temperature` is set, `options.num_predict` when `request.maxOutputTokens` is set, and `options.seed` when `request.seed` is set. A 200 response `{ "model": string, "message": { "role": "assistant", "content": string }, "done": true, "done_reason": "stop" | "length" | string, "prompt_eval_count": number, "eval_count": number }` SHALL become `{ text: content, model: response.model ?? config.model, finishReason: "stop" for "stop", "length" for "length", "other" otherwise or when absent, usage: { inputTokens: prompt_eval_count, outputTokens: eval_count } with absent counts left out }`. The call SHALL end after `options.timeoutMs ?? config.timeoutMs`; a per-call `timeoutMs` that is not an integer from 1 to 1800000 SHALL be rejected with a `ModelError` of code `invalid_input` before any request is sent.

#### Scenario: Request shape

- **GIVEN** a provider for `FAKE` with model `m`, `numCtx` 4096, API key `k-secret`, and a reply `{ content: "{}" }`
- **WHEN** `chat({ messages: [{ role: "user", content: "hi" }], format: "json", temperature: 0.2, maxOutputTokens: 100, seed: 7 })` is called
- **THEN** the fake saw one `POST /api/chat` with the headers above including `authorization: Bearer k-secret`, and a body equal to `{ model: "m", messages: [{ role: "user", content: "hi" }], stream: false, format: "json", options: { num_ctx: 4096, temperature: 0.2, num_predict: 100, seed: 7 } }`

#### Scenario: Minimal request

- **WHEN** `chat({ messages: [...], format: "text" })` is called on a provider without API key
- **THEN** the body has no `format` key and `options` is `{ num_ctx: 16384 }`; and there is no `authorization` header

#### Scenario: Path prefix

- **GIVEN** a provider for `FAKE + "/base"`
- **WHEN** `chat` is called
- **THEN** the fake saw `POST /base/api/chat`

#### Scenario: Response mapping

- **GIVEN** a reply `{ model: "m:latest", content: "hello", doneReason: "length", promptEvalCount: 11, evalCount: 5 }`
- **WHEN** `chat` is called
- **THEN** the result is `{ text: "hello", model: "m:latest", finishReason: "length", usage: { inputTokens: 11, outputTokens: 5 } }`; and with a reply that has no counts and no `done_reason` the result is `{ text, model, finishReason: "other" }` without `usage`

#### Scenario: One request, no extras

- **WHEN** `chat` is called once
- **THEN** the fake recorded exactly one request and no request to any path other than `/api/chat`

#### Scenario: Per-call timeout

- **GIVEN** a reply that never answers
- **WHEN** `chat(req, { timeoutMs: 300 })` is called
- **THEN** it rejects with `provider_timeout` between 250 and 2000 ms after the call

#### Scenario: Invalid per-call timeout

- **WHEN** `chat(req, { timeoutMs: 0 })` and `chat(req, { timeoutMs: 1.5 })` are called
- **THEN** both reject with `invalid_input`, and the fake saw no request

### Requirement: Errors

`chat` SHALL reject with: `provider_unreachable` when the connection is refused or the host cannot be resolved; `provider_timeout` when the time limit passes; `provider_cancelled` when `options.signal` aborts (also when it is already aborted, before any request); `model_not_found` for HTTP 404 whose JSON body has an `error` string containing `not found`; `provider_http_error` (with `details.status` the HTTP status) for every other status outside 200 to 299, including 3xx (redirects SHALL NOT be followed); `provider_bad_response` when a 200 answer is not a JSON object or has no string `message.content`; `response_too_large` when the body exceeds 8 MiB (the read SHALL stop at the cap). No message or `details` SHALL contain the API key, the host, the request or the response body.

#### Scenario: Refused

- **GIVEN** a provider for a closed local port
- **WHEN** `chat` is called
- **THEN** it rejects with `provider_unreachable` and the message contains neither the host nor the port

#### Scenario: Statuses

- **GIVEN** replies with status `500`, `401`, `403`, `429`, and `404` with body `{ "error": "something else" }`
- **WHEN** `chat` is called for each
- **THEN** each rejects with `provider_http_error` and `details.status` equal to the status

#### Scenario: Model not found

- **GIVEN** a reply with status `404` and body `{ "error": "model 'x' not found" }`
- **WHEN** `chat` is called
- **THEN** it rejects with `model_not_found`

#### Scenario: Redirect is not followed

- **GIVEN** a reply with status `302` and `Location` pointing to a second fake server
- **WHEN** `chat` is called
- **THEN** it rejects with `provider_http_error` (`details.status` `302`) and the second server saw no request

#### Scenario: Bad answers

- **GIVEN** replies with body `not json`, `[]`, `{}`, `{ "message": { "content": 5 } }`, and an empty body, each with status 200
- **WHEN** `chat` is called for each
- **THEN** each rejects with `provider_bad_response`

#### Scenario: Too large

- **GIVEN** a 200 reply whose body is 9 MiB
- **WHEN** `chat` is called
- **THEN** it rejects with `response_too_large` and the process did not buffer the whole body (the fake saw its connection closed before it sent more than 9 MiB)

#### Scenario: Cancel

- **GIVEN** a reply that never answers and an `AbortController`
- **WHEN** `chat(req, { signal })` is started and `abort()` is called after 200 ms; and when `chat` is called with an already aborted signal
- **THEN** the first rejects with `provider_cancelled` within 1000 ms of the abort; the second rejects with `provider_cancelled` and the fake saw no request for it

#### Scenario: No secrets in errors

- **GIVEN** a provider with API key `k-canary-4` and host `FAKE`, and replies of each failure above
- **WHEN** every error is serialised (`message` and `JSON.stringify(error)`)
- **THEN** none contains `k-canary-4`, the host name, the port, or text of the response body

### Requirement: Streaming

`chatStream(request, options?)` SHALL send the same request as `chat` with `"stream": true` and read the answer as lines of JSON (one object per line): each line `{ "message": { "content": string }, "done": false }` becomes a `delta` event (an empty `content` yields no event); the line with `"done": true` becomes the `done` event with the finish reason, model and usage mapped as for `chat`. The same errors apply, including during the stream: a line that is not a JSON object, a line with an `error` string, or an answer that ends without a `done` line SHALL end the iteration with `provider_bad_response`; a timeout, an abort and the size cap (8 MiB in total) behave as for `chat`. Breaking out of the iteration SHALL close the connection.

#### Scenario: Deltas and done

- **GIVEN** a streaming reply of the lines `{"message":{"content":"Hel"},"done":false}`, `{"message":{"content":"lo"},"done":false}`, `{"done":true,"done_reason":"stop","prompt_eval_count":3,"eval_count":2}`
- **WHEN** `chatStream` is consumed
- **THEN** the events are `delta` `"Hel"`, `delta` `"lo"`, `done` `{ model: "m", finishReason: "stop", usage: { inputTokens: 3, outputTokens: 2 } }`, and the request body had `"stream": true`

#### Scenario: Lines split across chunks

- **GIVEN** the same reply delivered in chunks that cut lines in the middle
- **WHEN** `chatStream` is consumed
- **THEN** the same events are produced

#### Scenario: Broken streams

- **GIVEN** a stream whose second line is `oops`; a stream with a line `{"error":"boom"}`; a stream that ends without a `done` line
- **WHEN** each is consumed
- **THEN** each ends with a `provider_bad_response` rejection after the deltas that were valid

#### Scenario: Early exit

- **WHEN** the consumer stops after the first event
- **THEN** the fake sees the connection closed within 1000 ms

### Requirement: Health check

The Ollama provider SHALL have `checkHealth(options?)`: `GET <host>/api/tags` (same headers, a 10 second limit unless `options.timeoutMs`), resolving to `{ reachable: boolean, modelAvailable: boolean, models: string[] }` and never rejecting for an unreachable or failing server. `models` holds at most 100 names from `models[].name`. `modelAvailable` is `true` if a name equals the configured model, or the configured model has no `:` and a name equals the model plus `:latest`. A connection failure, a timeout or a cancel counts as `reachable: false`; any HTTP answer counts as `reachable: true`, and a non-2xx answer or one that is not the expected shape gives `modelAvailable: false` and `models: []`.

#### Scenario: Available

- **GIVEN** a tags reply `{ "models": [{ "name": "llama3.1:8b" }, { "name": "qwen2.5:7b" }] }` and a provider for model `qwen2.5:7b`
- **WHEN** `checkHealth` is called
- **THEN** the result is `{ reachable: true, modelAvailable: true, models: ["llama3.1:8b", "qwen2.5:7b"] }`

#### Scenario: Latest tag

- **GIVEN** a tags reply with `{ "name": "mistral:latest" }` and a provider for model `mistral`
- **WHEN** `checkHealth` is called
- **THEN** `modelAvailable` is `true`

#### Scenario: Missing model and server problems

- **WHEN** the model is not listed; the server answers `500`; nothing listens
- **THEN** the results are `{ reachable: true, modelAvailable: false, models: [...] }`, `{ reachable: true, modelAvailable: false, models: [] }`, `{ reachable: false, modelAvailable: false, models: [] }`

### Requirement: No telemetry, no other destinations

The Ollama provider SHALL send requests only to the configured host, only the requests described above, and SHALL NOT read the environment, the file system or any URL other than through `loadModelConfig`.

#### Scenario: Nothing else

- **WHEN** a provider performs `chat`, `chatStream` and `checkHealth` against `FAKE`
- **THEN** the fake recorded only `POST /api/chat` twice and `GET /api/tags` once, and no connection came from the package to any other address

### Requirement: A key is not sent over plain http to a remote host

`loadModelConfig` SHALL report an error naming `OLLAMA_HOST`, "must use https when an API key is set, unless the host is local", when `OLLAMA_API_KEY` (or `OLLAMA_API_KEY_FILE`) is valid and `OLLAMA_HOST` is an `http` URL whose host `classify` reports as remote. `createOllamaProvider` SHALL throw `invalid_config` for the same pair of `host` and `apiKey`. An `https` host with a key, an `http` host that is local (`localhost`, `127.0.0.1`, `::1`) with a key, and a remote `http` host without a key SHALL be accepted. The error SHALL NOT contain the key.

#### Scenario: Remote http with a key

- **WHEN** `loadModelConfig` is called with `OLLAMA_HOST` `http://ollama.example.com:11434`, `MODEL_ALLOW_REMOTE` `true` and `OLLAMA_API_KEY` `k-canary`
- **THEN** the result has exactly one error, for `OLLAMA_HOST`, and no error message contains `k-canary`

#### Scenario: The allowed forms

- **WHEN** the same is called with `https://ollama.example.com` and a key, with `http://localhost:11434`, `http://127.0.0.1:11434` and `http://[::1]:11434` and a key, and with the remote `http` host and no key
- **THEN** every result is ok
