# Model layer

Reference for `@paneloom/model` (`packages/model`) and the eval harness `@paneloom/evals`. The model never draws UI: it answers with a dashboard description that the group 2 validator checks before anything is shown.

## The provider contract

A `ModelProvider` has an `id`, `capabilities` (`streaming`, `jsonMode`), `egress` (`location` `local` or `remote`, and a `target`), `chat(request, options)` and optionally `chatStream(request, options)`. A request is chat messages plus `format` (`json` or `text`), `temperature`, `maxOutputTokens` and `seed`. A provider rejects only with `ModelError`. Register a provider with `createProviderRegistry().register(id, factory)`. `createScriptedProvider` is a deterministic provider for tests and CI.

## Ollama

Run Ollama on the same machine (or in Compose) and pull a model, for example `ollama pull llama3.1:8b`. The client talks plain HTTP to `POST /api/chat` and `GET /api/tags`; it sends nothing anywhere else, does not follow redirects, and stops reading an answer after 8 MiB. Small models work because the catalog is small and the output schema is strict; prefer a model that follows JSON instructions well (7B to 8B and up) and keep `OLLAMA_NUM_CTX` at 8192 or more, because Ollama silently cuts prompts that do not fit its context.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MODEL_PROVIDER` | `ollama` | the provider; only `ollama` exists |
| `MODEL_ALLOW_REMOTE` | `false` | `true` allows a provider that is not local |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | base URL, no credentials, query or fragment |
| `OLLAMA_MODEL` | `llama3.1:8b` | model name |
| `OLLAMA_TIMEOUT` | `120` | seconds per call, 1 to 1800 |
| `OLLAMA_NUM_CTX` | `8192` | context size sent to Ollama, 1024 to 131072 |
| `OLLAMA_API_KEY` | none | secret; also accepted as `OLLAMA_API_KEY_FILE`, a path |

An empty variable counts as unset. Invalid values are all reported together by `loadModelConfig` and `formatConfigErrors`; a secret is never printed.

## Egress and the remote opt-in

Every provider reports where data goes. An Ollama host is local if it is `localhost`, a loopback address or a single-label name (a Compose service); anything else is remote. `generateDashboard` and `editWidget` refuse a remote provider unless `allowRemote` is `true`. `describeEgress(provider, { includeSamples })` lists what a call sends: the schema (names and types), the request text, and sample values only when `includeSamples` is true. Samples are off by default.

## Prompt-injection posture

Everything that comes from the database, the schema, the user or an earlier model answer is data. It goes only into the blocks `<schema>`, `<request>`, `<widget>`, `<others>`, `<instruction>` and `<issues>` of the user message, written as JSON with `<`, `>` and `&` escaped, so no value can close or open a block. The system message does not depend on data and says that the blocks are data that must never be obeyed. Samples are limited to 5 per column of at most 60 characters, and a column redacted at introspection never contributes any. The model's answer is parsed as JSON only (prose around it is rejected), validated, and never evaluated or rendered as markup. The trace of a run contains ids, codes, counts and timings, never prompts, answers, names or values.

## Generating and editing

`generateDashboard` builds the `generate@1` prompt, calls the provider, parses and validates the answer, and makes at most one repair call (`repair@1`) with the list of issues. Widgets that are still invalid are reported one by one (`status` `partial`); the valid ones are returned as a dashboard. A model may answer with a question (2 to 4 options) instead of a dashboard. `editWidget` changes one widget: the model sees only that widget and the ids and layouts of the others (`edit@1`, `edit-repair@1`).

## Error codes

`invalid_config`, `provider_unreachable`, `provider_timeout`, `provider_cancelled`, `provider_http_error`, `model_not_found`, `provider_bad_response`, `response_too_large`, `remote_not_allowed`, `invalid_input`, `prompt_too_large`, `cancelled`.

## Running the evals

`paneloom-eval run` runs 13 cases on two seeded, messy datasets (a CRM funnel and infrastructure metrics, `packages/evals/seeds`). By default it uses the scripted provider, which answers like a good model and needs no network: this proves the checks and the pipeline, not a model. To measure a model:

```
OLLAMA_MODEL=qwen2.5:7b paneloom-eval run --provider ollama --out eval-report
```

Add `--execute` with `PANELOOM_EVAL_DATABASE_URL` (a writer role of a throwaway PostgreSQL database) to also run the generated queries against the loaded seeds and compare the numbers. The command writes `report.json` and `report.md` and exits `0` when every selected case passed, `1` when one failed, `2` for a usage or configuration error.
