## ADDED Requirements

### Requirement: A key is not sent over plain http to a remote host

`loadModelConfig` SHALL report an error naming `OLLAMA_HOST`, "must use https when an API key is set, unless the host is local", when `OLLAMA_API_KEY` (or `OLLAMA_API_KEY_FILE`) is valid and `OLLAMA_HOST` is an `http` URL whose host `classify` reports as remote. `createOllamaProvider` SHALL throw `invalid_config` for the same pair of `host` and `apiKey`. An `https` host with a key, an `http` host that is local (`localhost`, `127.0.0.1`, `::1`) with a key, and a remote `http` host without a key SHALL be accepted. The error SHALL NOT contain the key.

#### Scenario: Remote http with a key

- **WHEN** `loadModelConfig` is called with `OLLAMA_HOST` `http://ollama.example.com:11434`, `MODEL_ALLOW_REMOTE` `true` and `OLLAMA_API_KEY` `k-canary`
- **THEN** the result has exactly one error, for `OLLAMA_HOST`, and no error message contains `k-canary`

#### Scenario: The allowed forms

- **WHEN** the same is called with `https://ollama.example.com` and a key, with `http://localhost:11434`, `http://127.0.0.1:11434` and `http://[::1]:11434` and a key, and with the remote `http` host and no key
- **THEN** every result is ok
