## Decisions

- **Protocol.** `POST {base}/chat/completions` with `model`, `messages`, `temperature`, `max_tokens` (from `maxOutputTokens`) and, for `format: "json"`, `response_format: {"type":"json_object"}`. The answer is read from `choices[0].message.content`; `finish_reason` `stop` is `stop`, `length` is `length`, anything else `other`; `usage.prompt_tokens` and `completion_tokens` map to `Usage`. The base URL ends with a slash or not; the path is appended once.
- **Key.** `Authorization: Bearer <key>` and nothing else is sent to the configured base URL. The key comes from `OPENAI_COMPAT_API_KEY` or from the file named by `OPENAI_COMPAT_API_KEY_FILE` (not both), as the Ollama key does. It is never logged, never in an error message and never in a trace. Same validation rule as the Ollama key.
- **Transport.** `https` is required unless the host is local (loopback or a single-label name). Redirects are refused. The response size is capped like the Ollama client's. The call timeout defaults to 120 s (`OPENAI_COMPAT_TIMEOUT`, 1 to 1800).
- **Rate spacing.** `OPENAI_COMPAT_MIN_INTERVAL_MS` (default 0, up to 600000) is the least time between the start of two calls from one process; a call waits for its turn and the wait counts against its timeout. It exists for free tiers that allow few requests per minute. It does not coordinate several instances.
- **Errors.** The existing codes: `provider_unreachable` (network), `provider_timeout`, `provider_http_error` (non-2xx other than the next two), `model_not_found` (404 with a model error), `provider_bad_response` (not JSON or no content), `response_too_large`. Status 401 and 403 are `provider_http_error` with the message "The model server refused the key." The key and the response body never appear in the message.
- **Egress.** `egress.location` is `local` or `remote` by the same host rule as Ollama; `target` is the host.

## Open questions

- Whether the default `OPENAI_COMPAT_MIN_INTERVAL_MS` should be 0 or a safe value for a free tier.
- Whether to also accept `OPENAI_COMPAT_NUM_CTX`-like limits: not needed for hosted models, left out.
