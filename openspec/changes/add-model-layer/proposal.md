## Why

Task group 4 of `docs/spec.md` (section 9) is the part that turns words into a dashboard. The model emits a dashboard description; everything around it exists so that a weak local model can be used safely (principle 6) and a bad answer never reaches the screen (principle 4): a small stable provider interface, an Ollama client, a prompt builder that tells the model exactly what the catalog allows and treats data as data, a strict output parser, validation with the group 2 validator against the real schema, one repair retry, per-widget error states, point edits, a clarification flow, and an eval harness that measures all of it on seeded datasets with a deterministic provider in CI.

Everything is a library plus one CLI. It is checkable from the outside through public exports, a local fake Ollama HTTP server and a scripted provider, so the hidden suite needs no Ollama and no internet.

## What Changes

- A new package `@paneloom/model` (`packages/model`): `ModelProvider` interface and registry, a scripted provider, the Ollama client (plain HTTP, no SDK) with a pure environment loader, the prompt builder, the output parser, `generateDashboard`, `editWidget`, `describeEgress`, and a `testing` entry with a fake Ollama server.
- The existing package `@paneloom/evals` becomes the eval harness: seed datasets as SQL files (CRM funnel, infrastructure metrics), 13 cases, a runner that works with any provider, static and execute modes, a JSON and a Markdown report, a `paneloom-eval` CLI, and scripted answers so CI runs deterministically without a model.
- `docs/model.md`: the provider contract, Ollama setup, environment variables, the prompt-injection posture, the egress statement, how to run the evals.

## Capabilities

### New Capabilities

- `model-package`: package, exports, `ModelError`, provider registry.
- `model-provider`: the `ModelProvider` interface, scripted provider, egress description.
- `ollama-client`: environment loader, HTTP contract, errors, streaming, health.
- `prompt-builder`: prompt ids, content, limits, delimiting, the injection posture.
- `output-parsing`: extracting JSON, rejecting prose, the clarification shape.
- `dashboard-generation`: `generateDashboard`, repair, per-widget outcomes, clarification, trace, events.
- `widget-editing`: `editWidget`.
- `eval-harness`: seeds, cases, checks, runner, reports, CLI.
- `model-testing`: the fake Ollama server, test infrastructure, CI.

### Modified Capabilities

None of the group 1, 2 or 3 specs is edited. The `model-package` spec states which scenarios of group 1 (`monorepo-skeleton`) it amends, as `add-data-layer` did: a seventh package and new workspace edges (see `design.md`, open questions 1 and 2).

## Impact

- New `packages/model`; changes in `packages/evals` (new code, `seeds/`, `cases/`, `scripted/`, a `bin`).
- New exact-pinned runtime dependency in `@paneloom/evals`: `pg` (seed loading). `@paneloom/model` has no runtime dependency besides `@paneloom/catalog`.
- `docs/model.md` (new). A CI step for the evals integration tests. The Dockerfile copies the new `package.json` (as for group 3).
- New environment variables, read by `@paneloom/model` and documented in `docs/model.md`: `MODEL_PROVIDER`, `MODEL_ALLOW_REMOTE`, `OLLAMA_HOST`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT`, `OLLAMA_NUM_CTX`, `OLLAMA_API_KEY` (secret, also as `OLLAMA_API_KEY_FILE`). The backend reads them only when group 6 wires the model layer in; `docs/configuration.md` is updated then.

## Out of scope

- Groups 5 to 7: any UI, any HTTP endpoint, storing conversations or runs, running the generated queries against a source for the user (the eval harness does it only for its checks), rate limits and token budgets, the audit log.
- Remote model providers other than the opt-in rule itself: no OpenAI, Anthropic or other client is written. The interface and the opt-in gate exist so they can follow.
- Streaming to a screen (group 6 decides how to use `chatStream`), fine-tuning, embeddings, tool calling.
- A provider conformance suite for third parties (the interface is small; one can follow).
- Judging answer quality with another model.

## Honest limits

- The eval harness measures a pipeline, not a model: in CI the answers are scripted, so a green run proves the checks, the parsing and the repair logic, not that a model is good. Real numbers come from running `paneloom-eval run --provider ollama` by hand.
- The prompts are a first version. They are versioned (`generate@1`, ...) so evals can compare changes; their exact wording is not a contract, their properties are.
- The builder, the reviewer and the author of the hidden suite are one model family and can share a misreading of this change.
