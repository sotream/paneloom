# Model layer

Reference for `@paneloom/model` (`packages/model`) and the eval harness `@paneloom/evals`. The model never draws UI: it answers with a dashboard description that the group 2 validator checks before anything is shown.

## The provider contract

A `ModelProvider` has an `id`, `capabilities` (`streaming`, `jsonMode`), `egress` (`location` `local` or `remote`, and a `target`), `chat(request, options)` and optionally `chatStream(request, options)`. A request is chat messages plus `format` (`json` or `text`), `temperature`, `maxOutputTokens` and `seed`. A provider rejects only with `ModelError`. Register a provider with `createProviderRegistry().register(id, factory)`. `createScriptedProvider` is a deterministic provider for tests and CI.

## Ollama

Run Ollama on the same machine (or in Compose) and pull a model, for example `ollama pull llama3.1:8b`. The client talks plain HTTP to `POST /api/chat` and `GET /api/tags`; it sends nothing anywhere else, does not follow redirects, and stops reading an answer after 8 MiB. Small models work because the catalog is small and the output schema is strict; prefer a model that follows JSON instructions well (7B to 8B and up) and keep `OLLAMA_NUM_CTX` at 8192 or more, because Ollama silently cuts prompts that do not fit its context.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MODEL_PROVIDER` | `ollama` | the provider: `ollama` or `openai-compatible` |
| `MODEL_ALLOW_REMOTE` | `false` | `true` allows a provider that is not local |
| `GENERATE_ATTEMPTS` | `2` | attempts per generation, 1 to 5; see "Retrying a generation" |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | base URL, no credentials, query or fragment |
| `OLLAMA_MODEL` | `llama3.1:8b` | model name |
| `OLLAMA_TIMEOUT` | `120` | seconds per call, 1 to 1800 |
| `OLLAMA_NUM_CTX` | `8192` | context size sent to Ollama, 1024 to 131072 |
| `OLLAMA_API_KEY` | none | secret; also accepted as `OLLAMA_API_KEY_FILE`, a path |

An empty variable counts as unset. Invalid values are all reported together by `loadModelConfig` and `formatConfigErrors`; a secret is never printed.

## A hosted model: `openai-compatible`

For any server that speaks `POST /chat/completions` (OpenAI's protocol), such as Google's OpenAI-compatible Gemini endpoint, set `MODEL_PROVIDER=openai-compatible`. A hosted server is a remote host, so `MODEL_ALLOW_REMOTE=true` is needed, and the URL must use `https` unless the host is local. The provider does not stream and does not follow redirects. A call sends `model`, the messages, `temperature`, `max_tokens` and, for JSON, `response_format` `json_object`; the key goes only as `Authorization: Bearer` to the configured URL.

| Variable | Default | Meaning |
| --- | --- | --- |
| `OPENAI_COMPAT_BASE_URL` | required | base URL without credentials, query or fragment, for example `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `OPENAI_COMPAT_MODEL` | required | model name, for example `gemini-3.5-flash-lite` |
| `OPENAI_COMPAT_API_KEY` | none | secret; also accepted as `OPENAI_COMPAT_API_KEY_FILE`, a path (not both). Required for a host that is not local |
| `OPENAI_COMPAT_TIMEOUT` | `120` | seconds per call, 1 to 1800 |
| `OPENAI_COMPAT_MIN_INTERVAL_MS` | `0` | least time between the start of two calls of one process, 0 to 600000; for services with a low request rate. The wait counts against the timeout. It does not coordinate several instances |

These variables are refused when `MODEL_PROVIDER` is not `openai-compatible`. Errors use the same codes as Ollama; a 401 or 403 is `provider_http_error` with the message "The model server refused the key." The key and the body of an error answer are never in a message, a log line or a trace. With Compose, put the key in `deploy/.env` (ignored by git) as `PANELOOM_OPENAI_COMPAT_API_KEY`, or use a secret file; never in a file of the repository.

What goes to a hosted model is the schema (table and column names) and the request, and sample values only when the source has `includeSamples` on (see Egress below).

## Egress and the remote opt-in

Every provider reports where data goes. An Ollama host is local if it is `localhost`, a loopback address or a single-label name (a Compose service); anything else is remote. `generateDashboard` and `editWidget` refuse a remote provider unless `allowRemote` is `true`. `describeEgress(provider, { includeSamples })` lists what a call sends: the schema (names and types), the request text, and sample values only when `includeSamples` is true. Samples are off by default.

## Prompt-injection posture

Everything that comes from the database, the schema, the user or an earlier model answer is data. It goes only into the blocks `<schema>`, `<request>`, `<widget>`, `<others>`, `<instruction>` and `<issues>` of the user message, written as JSON with `<`, `>` and `&` escaped, so no value can close or open a block. The system message does not depend on data and says that the blocks are data that must never be obeyed. Samples are limited to 5 per column of at most 60 characters, and a column redacted at introspection never contributes any. The model's answer is parsed as JSON only (prose around it is rejected), validated, and never evaluated or rendered as markup. The trace of a run contains ids, codes, counts and timings, never prompts, answers, names or values.

## Generating and editing

`generateDashboard` builds the `generate@2` prompt, calls the provider, parses and validates the answer, and makes at most one repair call (`repair@2`) with the list of issues. Widgets that are still invalid are reported one by one (`status` `partial`); the valid ones are returned as a dashboard. A model may answer with a question (2 to 4 options) instead of a dashboard. `editWidget` changes one widget: the model sees only that widget and the ids and layouts of the others (`edit@2`, `edit-repair@2`).

**Pinned fields.** A widget may carry `pinned`, a list of paths a person set by hand (`/props/<key>`, `/query/orderBy`; see `docs/catalog.md`). The code, not the prompt, keeps them: `editWidget` takes the model's answer, replaces its `pinned` with the old list, copies every pinned path from the old widget (removing the path when the old widget had none), and only then validates. The result of a good edit carries `restored`, the pinned paths whose value the answer had changed (paths only, never values; an empty list when none). If the restored widget is invalid (for example the answer changed the component to one without a pinned prop), the issues go to the one repair call, and if that fails too the edit fails and the widget is unchanged. `generateDashboard` removes `pinned` from every widget the model writes, so a generated dashboard has no pins. The prompts do not mention pinned fields; teaching them needs the measured eval below.

## Error codes

`invalid_config`, `provider_unreachable`, `provider_timeout`, `provider_cancelled`, `provider_http_error`, `model_not_found`, `provider_bad_response`, `response_too_large`, `remote_not_allowed`, `invalid_input`, `prompt_too_large`, `cancelled`.

## Retrying a generation

A model, especially a small or fast one, does not always follow the catalog rules: one run may give a valid dashboard and the next a dashboard with an invalid widget. `GENERATE_ATTEMPTS` (default 2) is the number of whole generations (each with its one repair call) that a request may use. Generation stops at the first attempt whose widgets all validate and returns the attempt with the most valid widgets, the earlier one on a tie. A provider error (timeout, refused key, unreachable server), a cancelled call and a clarification end it at once, and a later provider error does not throw away an earlier usable attempt. Every attempt is a model call: its tokens count against `MODEL_TOKEN_BUDGET`, the provider's `OPENAI_COMPAT_MIN_INTERVAL_MS` spacing applies to every call, and the trace lists the entries of all attempts. `RATE_LIMIT_MODEL` counts the request, not each attempt. A request can take up to `GENERATE_ATTEMPTS` times as long and use that many times the tokens; set it to 1 for the old behaviour.

## Running the evals

`paneloom-eval run` runs 13 cases on two seeded, messy datasets (a CRM funnel and infrastructure metrics, `packages/evals/seeds`). By default it uses the scripted provider, which answers like a good model and needs no network: this proves the checks and the pipeline, not a model. To measure a model:

```
OLLAMA_MODEL=qwen2.5:7b paneloom-eval run --provider ollama --out eval-report
```

For a hosted model use `--provider openai-compatible`: the `OPENAI_COMPAT_*` variables are the configuration (`MODEL_ALLOW_REMOTE=true` is still needed for a remote host, and `GENERATE_ATTEMPTS` applies as in the app; set it to 1 to measure the model alone). `--repeat <n>` (1 to 20) runs every case n times, because one run says little about a model that is not deterministic: the report then shows, per case, the runs that passed and a count of the issue codes of the failures, and the pass rate over all runs. A run against a real model costs tokens and needs a key, so it is never part of CI; the key is never written to a report.

```
PANELOOM_OPENAI_COMPAT_BASE_URL=... paneloom-eval run --provider openai-compatible --repeat 5 --out eval-report
```

A change to the text of a prompt needs a measured before and after on this suite (at least 5 repeats), no drop in any case, no table, column or wording taken from the dataset in which the problem was found, an example only from a domain that no case uses, and a new prompt version.

Add `--execute` with `PANELOOM_EVAL_DATABASE_URL` (a writer role of a throwaway PostgreSQL database) to also run the generated queries against the loaded seeds and compare the numbers. The command writes `report.json` and `report.md` and exits `0` when every selected case passed, `1` when one failed, `2` for a usage or configuration error.
