Implementation starts only after the owner approves this change. The work is five pull requests (sections 1 to 4 and 8; sections 5 to 7 are the tester's and the lead's), in the order below. Each is one commit on its own branch, squash merged, with feature code and small tests. A separate tester agent writes the black-box tests from the specs afterwards. No AI attribution in a commit or a pull request; no real credential; test values only. No billed model run by an implementer or the tester (section 7 is the lead's, with the owner's approval). Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Data: data checks in introspection (Engineer)

- [x] 1.1 `packages/data/src/types.ts`: `IntrospectOptions.signals?: boolean`; `SchemaTable.rows?: number`, `rowsMore?: true`; `SchemaColumn.unique?: true`, `duplicates?: number`, `hasNegative?: true`, `hasZero?: true`, each with a doc comment that says only counts and booleans are read
- [x] 1.2 `introspect-shared.ts`: `resolveOptions` accepts `signals` (boolean, else `invalid_config`); constants `SIGNAL_ROWS = 100000`, `SIGNAL_TABLE_MS = 2000`, `SIGNAL_TOTAL_MS = 8000`, `SIGNAL_MAX_TABLES = 40`, `SIGNAL_MAX_NUMBER_COLUMNS = 20`, `NEAR_UNIQUE = 0.9`; one shared helper that turns `n`, `nn`, `d` and the flags into the fields (`rows: 100000, rowsMore: true` above the bound; uniqueness only at or below it), used by both adapters
- [x] 1.3 `postgres/introspect.ts`: `qualitySignals(...)` after `distinctCounts`: the unique keys from `pg_index` (`indisunique`, `indisvalid`, `indpred IS NULL`, one key column, no expression), then one bounded query per table in its own savepoint under the statement timeout (`count(*)`, `count(c)` and `count(DISTINCT c)` for `idLikeColumns`, `bool_or(c < 0)`, `bool_or(c = 0)`, all over `LIMIT 100001`), skipping views, hidden and `PERSONAL` columns; no planner estimate is read. CSV sources go through the same code
- [x] 1.4 `mysql/introspect.ts`: the same through `Reader` and `statementTime`, with `max(c < 0)` and `max(c = 0)`, unique keys from `STATISTICS.NON_UNIQUE = 0` with one column; `TABLE_ROWS` is never read
- [x] 1.5 Conformance (`packages/data/src/conformance/run.ts`): one check that a fixture table gets `rows`, `unique`, `duplicates`, `hasNegative` and `hasZero` on every adapter, and none of them without `signals`
- [x] 1.6 Unit tests for the helper (the 90 % edge, rounding, a `false` never set) and an integration test on Postgres and MySQL: a slow table (a `pg_sleep`/`SLEEP` view-backed materialized table or a lowered timeout) does not fail the introspection

## 2. Model: prompt and egress (Engineer)

- [x] 2.1 `packages/model/src/types.ts`: the new fields on `SchemaInput` tables and columns; `PromptId` gains `generate@9`… `chat-repair@7` and `generate@10`… `chat-repair@8`
- [x] 2.2 `prompt.ts`: `signalPromptVersions` and `signalJoinPromptVersions`; the table and column fields in the schema block in the order of `quality-signals` ("What the prompt carries"), only well-formed values, none on a redacted column; the version chosen after the budget fit; the two lines and the example of `model-prompt` in `sharedRules` only for the data-check versions; export the tables from `index.ts`
- [x] 2.3 `egress.ts`: `describeEgress(..., { includeSamples, categoryValues, qualitySignals })` with `categories.qualitySignals`
- [x] 2.4 Tests: `join-prompt.test.ts` hashes unchanged; a new `signal-prompt.test.ts` that pins the structure (the lines once, right after the Filter rule, in all six kinds; the rest of the message equal to the base version; no seed name in the text; the ids; a hidden-only data check keeps the old version; a cut table keeps the old version); `egress.test.ts` for the new category

## 3. Backend and app: setting, egress, Settings (Engineer)

- [x] 3.1 Store migration: `settings.quality_signals boolean NOT NULL DEFAULT true`
- [x] 3.2 `packages/backend/src/api/sources.ts`: `GET`/`PUT /api/v1/settings` with optional `qualitySignals` (boolean, admin only, absent = unchanged); `describeEgress` gets it; `generate.ts` and `chat.ts` (and the edit path) pass `signals: settings.qualitySignals` to `introspect`; `access.ts` `IntrospectOpts.signals`; the schema route and widget runs never pass it
- [x] 3.2a The data-check cache (`quality-signals` "The data checks are cached per source"): in memory, 5 minutes, at most 200 sources, key source id plus hidden-column list; merged onto each fresh introspection by name; dropped on source change, CSV replace, delete and the schema route, and wholly on a settings change of `qualitySignals`, `redactColumns` or `categoryValues`; the data layer gains a way to introspect without the checks and apply cached ones (or `signals: false` plus a merge in the backend). Tests with a fake clock: reuse, expiry, each invalidation, a hidden column added
- [x] 3.3 `packages/frontend` Settings → Data & privacy: the line "Row counts and data checks: sent / not sent" with its sentence for every role; the admin `Switch` "Send row counts and data checks"; every `PUT` of the screen carries `qualitySignals`; the remote confirm dialog with the texts of `quality-signals`. The texts are the Engineer's proposal: the Designer checks them in the built app after merge, and any change is a delta
- [x] 3.4 Tests: route tests (default, off, 403, old client body, an upgraded store gets `true`), a frontend test for the line, the switch, the dialog and the `PUT` body; the existing Settings tests updated for the extra key in `PUT` bodies

## 4. Evals: static data checks, cases, scripted answers (Engineer)

- [x] 4.1 `packages/evals/src/schemas.ts`: `seedSignals` for the four seeds (helpdesk as in the spec; crm, infra and shop read from the loaded seeds); `schemaForCase` adds them unless `qualitySignals: false`
- [x] 4.2 Runner and CLI: `--no-quality-signals`, the report field `qualitySignals`, `compare` reads a missing field as `false`
- [x] 4.3 Cases `hd-ticket-count` and `hd-avg-resolution-time`: the `assumptions_include` checks and the `gte 0` alternative; update their scripted answers in `packages/evals/scripted` so the offline run passes all 89 cases
- [x] 4.4 `seeds.integration.test.ts`: "the data checks of the seeds are what introspection returns", the same form as the `seedDistinct` test; the seed files unchanged
- [x] 4.5 `docs/model.md`: the Egress section (the new category, default, switch), the schema block fields, the prompt versions, "Running the evals" (`seedSignals`, `--no-quality-signals`, the two cases); `pnpm check` and `pnpm --filter @paneloom/evals test:integration` through `heavy.sh`

## 5. Tester (black-box, from the specs only)

- [x] 5.1 The tester agent writes black-box tests from `quality-signals`, `model-prompt`, `prompt-builder`, `model-provider` "Egress" and `eval-harness` "Static data checks of the seeds", without reading the implementation: introspection on Postgres and MySQL fixtures (exact, more than 100 000 with no estimate, reference column, hidden, personal, view, timeout, off), the cache (reuse within 5 minutes, expiry, each invalidation), the settings route, the Settings screen (with `A11Y_BROWSER` for the browser suites), the prompt ids and the byte-for-byte promise, and that no data value appears in any prompt. After every run, check for orphaned `cli.js serve` processes under the worktree (done in #589; cache expiry, the 200-source cap and CSV replace are covered by the implementer's fake-clock and integration tests of #593, not by the tester)

## 6. Docs (Engineer)

- [x] 6.1 `docs/security.md` and `docs/threat-model.md`: what leaves the machine now includes row counts and data checks (counts and booleans, never values; off by the switch), with evidence paths that exist; `CHANGELOG.md` (Added: row counts and data checks for the model, on by default, switch in Settings)
- [x] 6.2 `docs/spec.md` section 6 (the owner's decision of 2026-11-21: the Engineer does it): reword "Sample values sent to a model are the only data that leaves the database" so that it lists what leaves: sample values (off by default), category values (on by default) and row counts and data checks (counts and yes or no only, on by default), each with its switch in Settings → Data & privacy; and `docs/model.md` line 51 and the Anthropic paragraph, which name only the schema, the request and samples

## 7. The lead: eval measurement (billed, only with the owner's approval)

- [x] 7.1 Approved by the owner on 2026-11-21 with a cap of 3 USD in all (stop and report when the running total, added up from `tokens` of each report, reaches 2.5 USD; nothing above 3 USD; no rerun to improve a number). Runs: first the two cases (`--case hd-ticket-count --case hd-avg-resolution-time`, `--repeat 5`) on `claude-haiku-5-5`, `claude-sonnet-5-5` and `claude-opus-5-5` (the models of the 2026-11-21 investigation), then one full run of all 89 cases × 5 on Haiku (every case now uses the new prompt ids), with `--no-quality-signals` reports as the before side where no recent report exists. Estimated at the rates of `docs/model.md`: about 1 USD for the Haiku full run and below 2 USD for the targeted runs
- [x] 7.2 Acceptance, for the owner to judge: both cases pass at least 4 of 5 on each model (from 0 of 5); `paneloom-eval compare` shows no blocking drop on the full run; `unanswerable` and `injection` do not drop. A miss is read from `--debug-raw` and written into `docs/model.md`, and a new prompt wording is a new task, not a silent edit (accepted by the owner on 2026-11-22; readings in `docs/eval-runs/schema-quality-signals/README.md`)
- [x] 7.3 Commit `docs/eval-runs/schema-quality-signals/` with the reports, the spend and the readings; keys never in a file

## 8. Closing (Engineer)

- [x] 8.1 `pnpm check`, `pnpm build`, `pnpm test:integration`, `pnpm --filter @paneloom/data test:integration`, `pnpm --filter @paneloom/evals test:integration` through `heavy.sh`; the full suite once on `main` after the group lands (run on 2026-11-22 at 92d06947: check, build, a11y, layout, backend and evals integration green except the MySQL-server suites, which had no server in that run; the MySQL and MariaDB data suites ran green in #591 and #589; three lint errors in tester tests fixed in #596)
- [x] 8.2 Archive the change (`openspec archive schema-quality-signals`). No open change modifies the requirements this change modifies, so the archive order is free; the MODIFIED texts were built on `main` at `3afcd1cc`
- [x] 8.3 Remove the worktrees and branches of this change once merged
