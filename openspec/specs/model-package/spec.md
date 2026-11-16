# model-package Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: The workspace package

The repository SHALL contain `packages/model`, a pnpm workspace package named `@paneloom/model` with `"private": true` and `"type": "module"`. Its `dependencies` SHALL be exactly `@paneloom/catalog` (`workspace:*`). It SHALL define the scripts `lint`, `typecheck`, `test` and `build`, and `pnpm check` SHALL run its tests without Docker, PostgreSQL, Ollama or network access. Its `exports` map SHALL have exactly two entries: `.` and `./testing`. `@paneloom/evals` SHALL additionally depend on `@paneloom/model` and `@paneloom/data` (`workspace:*`) and on `pg` (exact version).

This requirement amends `monorepo-skeleton` of the group 1 change and `data-package` of the group 3 change: the workspace has seven packages (the six of group 3 plus `model`), and the declared workspace dependency edges are those of group 3 plus `model -> catalog`, `evals -> model` and `evals -> data`. All other group 1 requirements apply to the new package unchanged.

#### Scenario: Packages

- **WHEN** `pnpm -r list --depth -1 --json` is run in a fresh clone after install
- **THEN** the workspace packages are `@paneloom/catalog`, `@paneloom/design-system`, `@paneloom/backend`, `@paneloom/frontend`, `@paneloom/evals`, `@paneloom/data` and `@paneloom/model` (plus the root)

#### Scenario: Declared edges

- **WHEN** the `workspace:*` dependencies of the seven packages are listed
- **THEN** they are `design-system -> catalog`, `frontend -> design-system`, `evals -> catalog`, `data -> catalog`, `model -> catalog`, `evals -> model`, `evals -> data`

#### Scenario: Dependencies

- **WHEN** `packages/model/package.json` is read
- **THEN** `dependencies` has exactly the key `@paneloom/catalog`, `exports` has exactly the keys `.` and `./testing`, and `packages/evals/package.json` has `pg` with an exact version

#### Scenario: Check needs no services

- **WHEN** `pnpm check` is run with no Docker daemon, no PostgreSQL, no Ollama and no network
- **THEN** it exits `0`, and the unit tests of `@paneloom/model` and `@paneloom/evals` ran

### Requirement: Public API

The entry `@paneloom/model` SHALL export these values: `createOllamaProvider`, `loadModelConfig`, `formatConfigErrors`, `createProviderRegistry`, `createScriptedProvider`, `describeEgress`, `ModelError`, `modelErrorCodes`, `buildPrompt`, `promptVersions`, `promptLimits`, `describeCatalog`, `parseModelOutput`, `generateDashboard`, `editWidget`; and these types: `ModelProvider`, `ProviderCapabilities`, `Egress`, `ChatMessage`, `ChatRequest`, `ChatResponse`, `StreamEvent`, `CallOptions`, `ModelConfig`, `OllamaConfig`, `ConfigIssue`, `SchemaInput`, `BuildPromptInput`, `BuiltPrompt`, `PromptId`, `ParseResult`, `Clarification`, `GenerationResult`, `WidgetOutcome`, `Trace`, `TraceAttempt`, `GenerationEvent`, `EditResult`. The entry `@paneloom/model/testing` SHALL export `startFakeOllama`. The package SHALL make no network connection except through a provider it was given or created, and SHALL NOT import any `node:` module except in `loadModelConfig` (which reads secret files) and the `testing` entry.

#### Scenario: Values exist

- **WHEN** the two entries are imported
- **THEN** every value named above is defined; the functions among them have type `function`

#### Scenario: Node built-ins

- **WHEN** the source files of `packages/model/src` other than the config loader and `testing` are searched for imports of `node:` modules
- **THEN** none is found

### Requirement: ModelError

`ModelError` SHALL extend `Error` with `name` `"ModelError"`, `code` (one of `modelErrorCodes`), `message` (a single line of at most 300 characters), and optional `details` (a plain object of strings and numbers). `toJSON()` SHALL return `{ code, message }` plus `details` when set. `modelErrorCodes` SHALL contain exactly: `invalid_config`, `provider_unreachable`, `provider_timeout`, `provider_cancelled`, `provider_http_error`, `model_not_found`, `provider_bad_response`, `response_too_large`, `remote_not_allowed`, `invalid_input`, `prompt_too_large`, `cancelled`. A message SHALL NOT contain an API key, a prompt, model output, a sample value or an SQL text.

#### Scenario: Shape

- **WHEN** a `ModelError` is produced by any function of the package
- **THEN** `error instanceof Error` and `error instanceof ModelError` are `true`, `name` is `"ModelError"`, `code` is in `modelErrorCodes`, `message` matches `^[^\n]{1,300}$`, and `JSON.parse(JSON.stringify(error))` has `code` and `message`

#### Scenario: Code list

- **WHEN** `modelErrorCodes` is read
- **THEN** it contains exactly the 12 codes above

### Requirement: Provider registry

`createProviderRegistry()` SHALL return `{ register(id, factory), create(id, config), ids() }`. It SHALL start with `ollama` registered (factory: `createOllamaProvider`). `register` SHALL throw a `ModelError` of code `invalid_config` when `id` does not match `^[a-z][a-z0-9_-]{0,31}$`, `factory` is not a function, or `id` is already registered. `create` SHALL call the factory with the config and return its provider, and SHALL throw `invalid_config` for an unknown id or when the factory returns an object that is not a valid `ModelProvider`. `ids()` SHALL return the ids in registration order.

#### Scenario: Default

- **WHEN** `createProviderRegistry()` is called
- **THEN** `ids()` is `["ollama"]`

#### Scenario: A third-party provider

- **GIVEN** a factory returning a valid provider with `id` `"fake"`
- **WHEN** it is registered as `"fake"` and `create("fake", {})` is called
- **THEN** `ids()` is `["ollama", "fake"]` and `create` returns that provider

#### Scenario: Rejections

- **WHEN** `register("ollama", f)`, `register("Bad Id", f)`, `register("x", 5)` are called, and `create("nope", {})`
- **THEN** each throws a `ModelError` of code `invalid_config`, and `ids()` is unchanged

### Requirement: Documentation

`docs/model.md` SHALL document: the `ModelProvider` contract, how to run Ollama and which models suit the catalog, every environment variable of `ollama-client` with its default, the prompt-injection posture, the egress statement and the remote opt-in, every code of `modelErrorCodes`, and how to run the evals.

#### Scenario: Complete

- **WHEN** `docs/model.md` is read
- **THEN** it contains every value of `modelErrorCodes`, every environment variable of the `ollama-client` spec, the words `allowRemote` and `paneloom-eval`
