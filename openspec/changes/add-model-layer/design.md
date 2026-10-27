## Context

Spec section 5 defines the generation flow: schema pass, plan, validate, one repair retry, per-widget error state, point edit, clarification. Section 6 says model output is untrusted, sample values are the only data that leaves the database, local Ollama is the default, and a remote provider needs an explicit switch that states what leaves the machine. Section 8 asks for an `evals` package with natural-language requests, expected results, seeded messy datasets (CRM funnel, infrastructure metrics), run against several models with a pass rate. Groups 2 and 3 delivered the validator (`validateDashboard`, `validateWidget`, `SourceSchema`) and introspection (`Schema`, `toSourceSchema`).

## Goals / Non-Goals

**Goals:** a provider interface that stays stable while providers change; a flow where every path ends in a typed result (dashboard, partial dashboard, clarification, failure) and never in an exception for model misbehaviour; prompts that give a small model what it needs and nothing it should obey from data; evals that run in CI without a model and with one by hand.

**Non-Goals:** everything in `proposal.md` under "Out of scope".

## Decisions

1. **New package `@paneloom/model`.** The model layer is needed by the backend (group 6) and the evals harness; neither should depend on the other, and the layer has no business with Fastify or `pg`. It depends only on `@paneloom/catalog`. It takes the schema as plain data (`SchemaInput`), which the group 3 `Schema` satisfies structurally, so it does not import `@paneloom/data`. Cost: the group 1 scenarios that list exactly six packages and the declared workspace edges are amended by this change (`model-package` states how), as group 3 did. The alternative, `packages/backend/src/model`, amends nothing but ties the layer to the service.
2. **Evals stay in `@paneloom/evals`** (spec section 3 names it). It gains workspace edges to `@paneloom/model` and `@paneloom/data` and a dependency on `pg` for loading seeds; execution checks use the read-only Postgres adapter.
3. **Provider interface.** `ModelProvider` has `id`, `capabilities` (`streaming`, `jsonMode`), `egress` (where data goes), `chat(request, options)` and an optional `chatStream(request, options)`. A request is chat messages plus `format` (`"json"` or `"text"`), `temperature`, `maxOutputTokens`, `seed`. A response is text, model name, finish reason, usage. All provider failures are `ModelError` with a closed code list; providers never throw anything else.
4. **Ollama** over plain HTTP: `POST /api/chat` (non-streaming and NDJSON streaming) and `GET /api/tags` for a health check. No SDK, no other network traffic, no redirects, a response size cap, one total timeout per call, `num_ctx` set explicitly because Ollama's default context silently truncates long prompts. Configuration is a pure function over an environment object, with the group 1 conventions (empty means unset, secrets also as `NAME_FILE`, all problems reported at once, secrets never echoed).
5. **Egress and the remote opt-in.** Every provider reports `egress = { location: "local" | "remote", target }`. `generateDashboard` and `editWidget` refuse a remote provider unless `allowRemote: true` (`remote_not_allowed`). An Ollama host counts as local if it is `localhost`, a loopback address, or a single-label host name (a Compose service); anything else is remote. `describeEgress` lists which categories of data a call sends (schema, request text, sample values) for the settings screen.
6. **Prompt builder.** Pure and deterministic: same input, same messages. Prompt ids are versioned strings: `generate@1`, `repair@1`, `edit@1`, `edit-repair@1`. The system message carries the rules, the output contract, the catalog description derived from the generated `catalog.v1.json` of `@paneloom/catalog`, and the statement that the data block is untrusted data. The data block is one JSON document inside `<schema>` tags in which every name and sample value is a JSON string with `<` and `>` written as unicode escapes, so no value can close the block or open another. Samples are off unless the caller passes `includeSamples: true`, and redacted columns never contribute samples.
7. **Output contract.** The model answers with exactly one JSON value, either a dashboard description or `{ "clarification": { "question", "options" } }` (for a point edit: one widget or a clarification). The parser accepts a bare JSON value or one fenced block that is the whole answer; any other text around the JSON is rejected, so a model that chats is repaired rather than guessed at.
8. **Flow of `generateDashboard`.** build prompt -> `chat` -> parse -> (clarification: return) -> validate with `validateDashboard` against the `SourceSchema` -> if anything is wrong, exactly one repair call that gets the issue list (at most 50 issues, the codes and paths of group 2) -> parse and validate again -> if still wrong, widgets are judged one by one with `validateWidget`; the valid ones form the returned dashboard, the others get an error outcome. Provider errors end the call with a failed result; they are not retried. Cancelling (`AbortSignal`) ends it with `cancelled`.
9. **Point edit.** The model sees the one widget, the instruction, the schema, the catalog, and only the ids and layout rectangles of the other widgets. Its replacement is checked with `validateWidget(replacement, { schema, others })`, must keep the widget's id, gets one repair, and the final dashboard is validated as a whole before it is returned.
10. **Trace.** Every result carries a trace: flow, provider, model, prompt ids, one entry per attempt (outcome, duration, issue count, usage, finish reason), total time, whether the prompt was truncated. It never contains prompt text, model output, sample values or widget content. Time comes from an injectable clock.
11. **Events.** An optional synchronous `onEvent` callback receives `attempt_started`, `attempt_finished`, `clarification` and `widget` events, so group 6 can show progress without the flow changing; exceptions thrown by the callback are ignored.
12. **Limits** that keep a weak model inside its context: request text up to 2000 characters, instruction up to 1000, prompt budget 18,000 characters (schema is cut, with a note, to fit), at most 5 samples per column of at most 60 characters, output up to 3072 tokens, `num_ctx` 8192, parsed JSON up to 1 MiB and 32 levels deep.
13. **Evals.** Seeds are SQL files (deterministic, no `random()`), given in full in the `eval-harness` spec with the aggregates they produce. 13 cases. Static mode checks the dashboard description only; execute mode also runs the widgets' queries through the group 3 read-only adapter on a loaded seed. Reports are JSON and Markdown; with `deterministic: true` (the default for the scripted provider) timings are zeroed so two runs are byte-identical. The CLI is `paneloom-eval`.
14. **Tests.** Unit tests need nothing external. A local fake Ollama HTTP server (`@paneloom/model/testing`) covers the client over a real socket. The only test that needs PostgreSQL (seed loading and execute mode) lives in `@paneloom/evals` as `*.integration.test.ts` and uses its own `pa-evals-<hex>` container with a runner like the one of `@paneloom/data`.
15. **Toolchain** as in the earlier groups; no new runtime dependency in `@paneloom/model` (global `fetch`, no SDK).

## Risks / Trade-offs

- Rejecting prose around JSON costs a repair call for chatty models; the alternative (guessing the JSON inside prose) hides drift and can pick a wrong object. The repair prompt is short and cheap.
- One repair means a hard failure on a second miss; per-widget outcomes soften it, a second retry would hide model weakness from the evals.
- Whole-dashboard repair resends the dashboard; for 24 widgets that is a long prompt. The 18,000-character budget applies, and an over-long previous answer is cut with a marker.
- Egress classification by host name is a heuristic (a single-label name could be remote); the settings screen shows the target so the user can judge, and `allowRemote` is explicit.

## Open questions

Each is answered with a default; it changes on the owner's word.

1. New package `packages/model` versus `packages/backend/src/model`. Answer: new package (decision 1). Fallback: backend subpath, nothing else moves. Amended group 1 scenarios: the package list (seven) and the edges.
2. Edges added. Answer: `model -> catalog`, `evals -> model`, `evals -> data`; all earlier edges stay. The orchestrator updates the hidden group 1 suite as for group 3.
3. Does `@paneloom/model` import `@paneloom/data`? Answer: no; `SchemaInput` is a structural subset of the data `Schema`.
4. Default Ollama model. Answer: `llama3.1:8b`, overridable with `OLLAMA_MODEL`; the evals are how a better default is chosen later.
5. Default host. Answer: `http://127.0.0.1:11434`.
6. What is a local Ollama host. Answer: loopback or a single-label name (decision 5).
7. Retries on provider errors. Answer: none; the caller sees `provider_unreachable` or `provider_timeout` at once.
8. Repair for point edits. Answer: one repair, like generation.
9. Clarifications in a row. Answer: after 2 prior clarifications (`priorClarifications >= 2`) the prompt forbids another, and a clarification answer is treated as an invalid output (repaired once).
10. Empty dashboards. Answer: a generated dashboard needs at least one widget; zero widgets is an invalid output (`empty_dashboard`) and is repaired.
11. All widgets invalid after repair. Answer: `failed` with code `no_valid_widgets`, not a partial result.
12. Which model output may rename or change a widget on edit. Answer: the component and everything else may change, the `id` may not.
13. Sample values. Answer: off by default; at most 5 per column, 60 characters each; a column redacted at introspection never contributes.
14. Temperature and seed. Answer: temperature `0.1` by default, no seed unless the caller passes one.
15. Streaming. Answer: part of the interface and implemented by the Ollama client; `generateDashboard` does not use it (group 6 decides).
16. Where the catalog description comes from. Answer: the generated `catalog.v1.json` of `@paneloom/catalog`, so the prompt cannot drift from the validator.
17. Provider conformance suite for third parties. Answer: not now; the interface is small.
18. Seed loading destination for execute mode. Answer: schemas `eval_crm` and `eval_infra` of the database named by `PANELOOM_EVAL_DATABASE_URL`, loaded by a writer role, read by the read-only adapter; a database that has `public.schema_migrations` is refused.
19. Real model runs. Answer: manual (`paneloom-eval run --provider ollama`); CI never calls a model and opens no outbound connection.
20. Report timings. Answer: real by default for `ollama`, zeroed for the scripted provider (deterministic mode).
21. Group 1 documents. Answer: `docs/configuration.md` is updated when group 6 wires the variables; until then `docs/model.md` is the reference.
