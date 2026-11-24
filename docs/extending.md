# Extending Paneloom

Three extension points are stable on purpose. Everything else is internal and may change.

## A model provider

A provider implements `ModelProvider` from `@paneloom/model`: an `id`, `capabilities`, `egress` (where data goes: `location` and `target`), `chat(request, options)` and optionally `chatStream`. It rejects only with `ModelError`. Register it with `createProviderRegistry().register(id, factory)`; the id matches `^[a-z][a-z0-9_-]{0,31}$`. `createScriptedProvider` is a deterministic provider for tests. Test the new provider with the eval harness in `packages/evals` (`pnpm --filter @paneloom/evals ...`). Contract and error codes: [model.md](model.md).

The service builds its provider with `createProviderFromConfig(config.model)` in `packages/backend/src/lifecycle.ts`. `MODEL_PROVIDER` accepts `ollama`, `openai-compatible` and `anthropic` (see [model.md](model.md)); a fourth provider needs a branch in `createProviderFromConfig` and in `MODEL_PROVIDER` validation (`packages/model/src/config.ts`).

## A data connector

A connector implements `DataSourceAdapter` from `@paneloom/data`: `type`, `capabilities`, `connect`, `introspect`, `compile(spec, schema, options)` (`options.distinct`: SELECT DISTINCT for a query of dimensions and no measure; the shared `compileQuery` takes a `Dialect` for the text of the SQL, see [data-sources.md](data-sources.md#the-dialect)), `execute` (and optionally `estimate`, the plan of a query without running it, which switches on the cost guard). It must be read-only by construction. Prove it with the conformance suite (`runConformance`, 28 checks including the injection corpus and the write attempt). Register it with `createAdapterRegistry().register(adapter)`. Writing guide: [data-sources.md](data-sources.md). The service builds its adapters with `createAdapterRegistry()` in `lifecycle.ts` (Postgres and MySQL/MariaDB registered) and picks one by the source's `type` (`deps.adapter.get(type)` in `packages/backend/src/api/context.ts`). Source records have the types `postgres`, `mysql` and `csv`, so a new type also needs the API validation in `packages/backend/src/api` and the connect form in the app.

## A catalog component

A component is an entry in `packages/catalog/src/catalog.ts` (usage note for the model, variants, size limits, how many measures and dimensions it takes) with a props schema in `props.ts`, and its name in `componentNames` and in the schema. Then:

1. Add the renderer in `packages/frontend/src/canvas` (and the chart code if it needs one), with states for loading, empty, error and the rest listed in [ui.md](ui.md).
2. Add fixtures and tests: the validator, the layout rules, the prompt description (`describeCatalog`) and the canvas.
3. Regenerate the JSON Schema (`pnpm --filter @paneloom/catalog build`).
4. Update [catalog.md](catalog.md).

A new component changes the public schema, so it follows the OpenSpec flow in [../CONTRIBUTING.md](../CONTRIBUTING.md) and a changelog entry. Sizes, variants and props are draft until the design-system work confirms them.
