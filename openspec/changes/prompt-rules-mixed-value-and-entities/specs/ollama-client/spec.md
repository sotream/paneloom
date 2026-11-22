## MODIFIED Requirements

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
