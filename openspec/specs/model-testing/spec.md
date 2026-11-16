# model-testing Specification

## Purpose
TBD - created by archiving change add-model-layer. Update Purpose after archive.

## Requirements

### Requirement: The fake Ollama server

`startFakeOllama(options?)` (entry `@paneloom/model/testing`) SHALL start an HTTP server on `127.0.0.1` at a random free port and resolve to `{ url, requests, connections, close() }`: `url` is `http://127.0.0.1:<port>`; `requests` an array that grows with a `RecordedRequest` `{ method, path, headers, body }` for every request (`headers` with lower-case names, `body` the parsed JSON when the request has a JSON content type, otherwise the text); `connections` the number of TCP connections accepted so far; `close()` ends all connections and the server and resolves when the port is free. `options` is `{ model?: string, tags?: string[], reply?: FakeReply | FakeReply[] | ((request: RecordedRequest, index: number) => FakeReply | Promise<FakeReply>) }`. It serves `POST /api/chat` with `reply` (the n-th reply for the n-th chat request, the last one repeated; default `{ content: "{}" }`) and `GET /api/tags` with `{ "models": [{ "name": <tag> }, ...] }` (`tags` default `[model ?? "m"]`); every other path gets `404` with `{ "error": "not found" }`. A `FakeReply` is one of:

- `{ content, model?, doneReason?, promptEvalCount?, evalCount?, delayMs? }`: a successful chat answer in the Ollama format (`model` default the option's model, `done` `true`, `done_reason` `doneReason ?? "stop"`, counts when given) after `delayMs`; when the request body has `"stream": true` the same content is sent as lines of JSON, `content` split into pieces of at most 8 characters, each `{ "model", "message": { "role": "assistant", "content": <piece> }, "done": false }`, then a final line with `"done": true`, `done_reason` and the counts;
- `{ status, body?, headers? }`: an answer with that status, the JSON body and the extra headers (for example `302` with `location`);
- `{ raw, status? }`: the exact body text (status default 200);
- `{ chunks, delayMs? }`: the body written in the given text chunks with `delayMs` between them (for lines cut in the middle);
- `{ bytes }`: a body of that many bytes, written in pieces of at most 64 KiB, stopping when the client disconnects;
- `{ hang: true }`: no answer until the connection or the server is closed.

#### Scenario: Recording

- **WHEN** a client sends `POST /api/chat` with a JSON body and the header `Authorization: Bearer k`
- **THEN** `requests[0]` is `{ method: "POST", path: "/api/chat", headers: { authorization: "Bearer k", ... }, body: <the parsed body> }` and `connections` is at least `1`

#### Scenario: Replies in order

- **GIVEN** `reply` `[{ content: "a" }, { content: "b" }]`
- **WHEN** three chat requests are sent
- **THEN** the answers have `message.content` `"a"`, `"b"`, `"b"`, each with `done` `true` and `done_reason` `"stop"`

#### Scenario: Function replies

- **GIVEN** `reply` `(req, i) => ({ content: String(i) + req.body.model })`
- **WHEN** two chat requests for model `x` are sent
- **THEN** the contents are `"0x"` and `"1x"`

#### Scenario: Streaming

- **GIVEN** `reply` `{ content: "0123456789" }` and a request with `"stream": true`
- **WHEN** the body is read
- **THEN** it is three lines of JSON: contents `"01234567"`, `"89"` with `done` `false`, and a final line with `done` `true`

#### Scenario: Tags and unknown paths

- **WHEN** `GET /api/tags` is sent to a server with `tags` `["a:1", "b:2"]`, and `GET /other`
- **THEN** the first answer is `{ "models": [{ "name": "a:1" }, { "name": "b:2" }] }`; the second is `404`

#### Scenario: Status and raw replies

- **WHEN** replies `{ status: 500, body: { error: "x" } }`, `{ raw: "not json" }`, `{ status: 302, headers: { location: "http://127.0.0.1:1/" } }` are used
- **THEN** the clients get exactly those statuses, bodies and headers

#### Scenario: Hang and close

- **GIVEN** `{ hang: true }` and a pending request
- **WHEN** `close()` is called
- **THEN** it resolves within 1000 ms and the client's request fails

#### Scenario: Local only

- **WHEN** the server is started
- **THEN** it listens on `127.0.0.1` only (a connection to the machine's other addresses at that port is refused), and after `close()` the port is free

### Requirement: Tests need no model and no internet

The tests of `@paneloom/model` and the static tests of `@paneloom/evals` SHALL use only scripted providers, the fake Ollama server and in-memory data; they SHALL make no connection except to `127.0.0.1`, need no Ollama, no model, no PostgreSQL and no Docker, and run in `pnpm check`. Tests that need PostgreSQL (seed loading, execute mode, the comparison of `seedSchemas` with introspection) SHALL be in files whose names end in `.integration.test.ts` and SHALL NOT run in `pnpm check`.

#### Scenario: Check without services

- **WHEN** `pnpm check` is run with no Docker, no PostgreSQL, no Ollama and no network other than loopback
- **THEN** it exits `0` and the tests of `@paneloom/model` and `@paneloom/evals` (without `*.integration.test.ts`) ran

#### Scenario: Split by name

- **WHEN** the test files of `packages/model` and `packages/evals` are listed
- **THEN** every file that imports `pg`, starts a container or opens a connection to PostgreSQL ends in `.integration.test.ts`, and `pnpm --filter @paneloom/evals test` and `pnpm --filter @paneloom/model test` do not run those files

#### Scenario: Only loopback

- **WHEN** the unit tests of the two packages run with outbound connections to any address other than `127.0.0.1` blocked
- **THEN** they pass

### Requirement: Integration tests of the evals

`pnpm --filter @paneloom/evals test:integration` SHALL run the PostgreSQL tests of `@paneloom/evals` against a container it starts itself, under the same rules as `data-testing` of the group 3 change with the name `pa-evals-` followed by 8 random lowercase hexadecimal characters: the image reference (with digest) of `deploy/compose.yaml`; a random superuser password never printed; the port published on `127.0.0.1` only; no volume; ready within 60 seconds or the message `PostgreSQL did not become ready`; the container removed synchronously before the process exits (normal end, failure, SIGINT, SIGTERM, SIGHUP) by a wrapper script that owns it (`packages/evals/scripts/run-integration.mjs`); no other container, volume or network touched; a missing Docker reported with a message that contains `docker`. The wrapper SHALL be tested without Docker, against stub `docker` and `vitest` programs on `PATH`, in a unit test (as `test/runner.test.ts` of `@paneloom/data`). A run SHALL have exactly one `pa-evals-*` container. Test files run one after another.

#### Scenario: One container, removed

- **WHEN** the integration tests run and `docker ps --filter name=pa-evals- --format '{{.Names}}'` is read during and after the run
- **THEN** during the run exactly one name matching `^pa-evals-[0-9a-f]{8}$` is listed, and after the run none from this run is listed

#### Scenario: The wrapper against stubs

- **GIVEN** stub `docker` and `vitest` programs on `PATH` that record their calls
- **WHEN** the wrapper is run and its process group gets SIGTERM, SIGINT or SIGHUP, and when it runs to a normal end and to a failing end
- **THEN** after the wrapper has exited, the record holds exactly one `docker rm -f -v pa-evals-<hex>` for the name it created, and no `prune`, `volume` or `network` call; without `docker` it exits `1` with a message that contains `docker` and creates nothing

#### Scenario: Pinned image

- **WHEN** the image reference the wrapper starts is compared with the PostgreSQL image of `deploy/compose.yaml`
- **THEN** they are equal and contain `@sha256:`

### Requirement: CI

`.github/workflows/ci.yaml` SHALL gain a job `evals` that runs on the runner's Docker with Node from the official tarball (as the job `data`), builds `@paneloom/catalog`, `@paneloom/data` and `@paneloom/model`, and runs `pnpm --filter @paneloom/evals test:integration`. The scripted evaluation SHALL also run in the job `check` after `pnpm build`: `node packages/evals/dist/cli.js run --provider scripted --out <dir>` must exit `0`. The rules of the `ci-pipeline` capability of group 1 apply to the job unchanged (pinned actions, `permissions: contents: read`, no `continue-on-error`, no `|| true`, no registry login, no push, no secrets other than `secrets.GITHUB_TOKEN`).

#### Scenario: Jobs

- **WHEN** the workflow is parsed
- **THEN** a job `evals` exists with a step that runs `pnpm --filter @paneloom/evals test:integration`, the job `check` has a step that runs the scripted evaluation, and the job names are `check`, `integration`, `audit`, `image`, `manifests`, `data` and `evals`

#### Scenario: The rules hold

- **WHEN** the workflow text is searched
- **THEN** none of `continue-on-error`, `|| true`, `docker login`, `--push`, `push: true`, `id-token` appears, and every `secrets.` reference is `secrets.GITHUB_TOKEN`

### Requirement: Docker image and workspace files

The `Dockerfile` SHALL copy `packages/model/package.json` in its dependency stage (next to the other packages' manifests) so that `pnpm install --frozen-lockfile` works inside the build.

#### Scenario: Image build

- **WHEN** `docker build .` is run
- **THEN** it exits `0`
