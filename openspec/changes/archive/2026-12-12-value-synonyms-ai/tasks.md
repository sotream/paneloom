Spec first. Approved by the owner before any code (design, open questions 1 to 5). Each group below is one commit on its own branch, one pull request, squash merged, in this order. This change is independent of `value-rules-in-prompt`.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run in groups 1 to 4. Offline tests use the scripted provider and a throwaway local PostgreSQL and MySQL bound to 127.0.0.1. The billed run is group 5, and the orchestrator starts it, after the owner's OK.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- `pnpm -r typecheck` before every merge (vitest does not typecheck).

## 1. Model and data

- [x] 1.1 `packages/data`: the city-column test (the word `city` as `PERSONAL` splits), `readCityKeys` (one read-only query, first 10 000 rows, 5 s, `variantKey` grouping, the representative, the cap of 20 keys and 64 characters), never a hidden, unique, view or non-text column; unit tests of the six scenarios of “Which column may be sent for synonyms”, PostgreSQL, MySQL and CSV.
- [x] 1.2 `packages/model`: `suggestSynonyms` and the prompt `synonyms@1` (`synonymPromptVersions`, `PromptId`), the strict parser and the checks of “The request for spelling synonyms”, 512 tokens, 8 s, no repair; scripted-provider tests, and a test that records the request length and shows no row count, table or column name.
- [x] 1.3 Check, with a diff of the built prompts of `generate`, `edit`, `chat`, `repair` and `select`, that none changed by one byte and none holds a city value.

## 2. Backend

- [x] 2.1 The cache (memory, 60 min, 200 entries, 60 s for a failure, drops on Replace file, settings change and source delete), the budget reservation, the failure log line (trace id, no value).
- [x] 2.2 `findings.ts`: after the code finds nothing to decide, the suggestion finding (`origin: "ai"`, one group, name by code, `Add to` for a rule name, `kept` check); the pick route accepts it with no change; “(suggested by AI)” in the Activity text.
- [x] 2.3 The egress description of the request and the `cityNames` line of `GET /api/v1/settings`; `describeEgress` unchanged; `docs/api.md` and the OpenAPI document.
- [x] 2.4 Integration tests of the scenarios of `value-synonyms` and the ADDED requirement of `value-merge-chat` with a scripted provider (viewer, setting off, hidden city, over the cap, failure, kept, Replace file).

## 3. Frontend

- [x] 3.1 The note line “Suggested by AI. These may be the same place.” on the `FindingCard` (a story in light and dark and the a11y checks), the one-group card without bulk buttons.
- [x] 3.2 Settings: the sentence with the exception and the line “City names: sent / not sent”; `ChatPanel` unchanged otherwise.

## 4. Docs

- [x] 4.1 `docs/spec.md` section 6 (“Nothing else from the database is sent” gets the exception, quoting the owner's decision), `docs/threat-model.md`, `docs/model.md` (the request, its limits and cost), `CHANGELOG.md`.

## 5. Evals (billed; needs the owner's OK of the budget first)

- [x] 5.1 `packages/evals`: `cases/synonyms.json` (14 cases and the 4 scripted-only), the checks, `paneloom-eval synonyms`, scripted files; the offline run passes all; the dashboard suite is unchanged (offline run passes as before).
- [ ] 5.2 Orchestrator, after the owner's OK: one billed run `paneloom-eval synonyms --provider anthropic --repeat 5` for Haiku 5.5 and Sonnet 5.5. Estimate: 14 cases x 5 = 70 runs per model, about 1 000 input and 150 output tokens each: Haiku about 0.02 USD, Sonnet about 0.25 USD, so about 0.3 USD; a ceiling of 1 USD including one diagnostic rerun of failed cases. No automatic run, no run by an implementer.
- [ ] 5.3 Root cause for every failed run (owner rule); fix the case or the prompt text; a prompt text change after the first run needs the same estimate again. Commit the record under `docs/eval-runs/value-synonyms-ai/`.

## 6. Checks and tester

- [x] 6.1 `pnpm -r typecheck`, `pnpm lint`, unit and integration tests, `pnpm storybook` build.
- [ ] 6.2 Tester (black-box, from `specs/` only, without reading the diff): a test for each scenario of `value-synonyms`, the ADDED requirement of `value-merge-chat` and the two MODIFIED ones; the prompt-identity scenario compares full prompt texts; free runs only; the browser suites with `A11Y_BROWSER` on throwaway servers.

## 7. After merge

- [ ] 7.1 Remove the worktree and the branch once the pull requests are merged.
