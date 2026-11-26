Implementation starts only after the owner approves this change. Each part is one commit on its own branch, squash merged: the implementer's pull request (sections 1 and 2), then the tester's (section 3), then the closing (section 4).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential, only test values. Never read `.env` files.
- No billed model run. Verification is unit tests and scripted replays.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. The rule (implementer)

- [x] 1.1 `packages/catalog/src/issues.ts`: add `alias_shadows_column` to `issueCodes`, after `join_disabled`.
- [x] 1.2 `packages/catalog/src/validate.ts`, `schemaAware`, after the joins are resolved and only when `env.requireReason` is on: for each measure with a `field` and each dimension, take `of(ref).names` of the table the reference reads, lowercase the alias, the field and the names, and add `alias_shadows_column` at `/query/<measures|dimensions>/<k>/alias` with `received` the alias when the alias is not the field and is one of the names. Use the message of design 1, with the real table name.
- [x] 1.3 Unit tests in `packages/catalog/test` for each scenario of the requirement: the measured answer, a measure, honest and cross-table aliases, case-insensitive, a hidden column, no `requireReason`. Update the tests that pin the list of `issueCodes`, and list them in the pull request body.
- [x] 1.4 Docs: add the code where the issue codes are listed for readers (`docs/catalog.md`), and add a `CHANGELOG.md` line.

## 2. Model flow (implementer)

- [x] 2.1 A scripted test in `packages/model/test`: `generate` with the scripted answers of the "repair gets the message" scenario. Assert that attempt 1 is invalid with `alias_shadows_column`, the repair prompt holds the message, and the result is ok. No change to `flow.ts` is expected. If one is needed, stop and ask.
- [x] 2.2 Run `pnpm --filter @paneloom/catalog test`, `pnpm --filter @paneloom/model test` and `pnpm --filter @paneloom/evals test` (the scoped tier for catalog changes), plus `pnpm check`.

## 3. Black-box tests and replay (tester, from the spec only)

- [x] 3.1 Tests from the requirement's scenarios against the public `validateDashboard` and `validateWidget` of `@paneloom/catalog`, with fixture schemas only. A bug found is an `it.fails("BUG: ...")` test. (Ticked at archive: tester #667.)
- [x] 3.2 A sweep test in `packages/evals/test`: validate every committed query of `scripted/*.json` and `scripted/*.alternatives.json` with `seedSchemas` of its case's dataset and `requireReason`, and assert no `alias_shadows_column`. Assert that `erp-spend-by-supplier-country.wrong.json`, `infra-readings-per-cluster.wrong.json` and `shop-orders-by-city-ambiguous.wrong.json` each give it. (Ticked at archive: tester #667.)
- [x] 3.3 Replay of `shop-top-customers-table`, scripted and offline: first the run-3 answer of the RCA (dimension `{"field":"id","alias":"customer_id"}` on `orders` joined to `customers`), then the `customers.id` answer. Assert `alias_shadows_column` on attempt 1 and an ok result. With `--execute` against the shop seed, where Postgres is available, also assert the case passes. If a `debug-raw.jsonl` of `docs/eval-runs/join-depth-and-names` exists locally (it is not committed), replay its `shop-top-customers-table` answers through `validateDashboard`: run 3 must give the issue, the others must not. Otherwise, skip and say so in the pull request. (Ticked at archive: tester #667.)
- [x] 3.4 `checkKnownAnswers` stays green on the seeded datasets (`pnpm --filter @paneloom/evals test:integration`, with PostgreSQL): the three wrong answers still fail. (Ticked at archive: tester #667.)

## 4. Closing

- [x] 4.1 `npx @fission-ai/openspec validate alias-shadow-guard --strict`, then archive once every box is ticked. (Ticked at archive: archived in the chore(openspec) archive pull request.)
