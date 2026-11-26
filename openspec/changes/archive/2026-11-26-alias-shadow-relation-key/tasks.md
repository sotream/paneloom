Implementation starts only after the owner approves this change. One pull request per part, squash merged. Archive after `alias-shadow-guard`.

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential, only test values. Never read `.env` files.
- No billed model run. Verification is unit tests and scripted replays.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. The message (implementer)

- [x] 1.1 `packages/catalog/src/validate.ts`, the `shadows` helper: decide the relation key by design 1 (relations of `sources[q.source]` from the real table) and build the message of design 2. Other messages unchanged.
- [x] 1.2 Unit tests in `packages/catalog/test`: the relation-key scenarios (dimension, measure), the three non-key pairs and `orders.id` as `status` keeping the old text, the length under 300, no `id` column in U (one branch only), no matching relation (old text).
- [x] 1.3 A scripted test in `packages/model/test`: `generate` with the replay of design 4 (attempt 1 invalid with `alias_shadows_column`, repair prompt holds the new message and not "pick an alias", result ok).
- [x] 1.4 `docs/catalog.md` if it quotes the message, and a `CHANGELOG.md` line.
- [x] 1.5 Run `pnpm --filter @paneloom/catalog test`, `pnpm --filter @paneloom/model test`, `pnpm --filter @paneloom/evals test` and `pnpm check`.

## 2. Black-box tests (tester, from the spec only)

- [x] 2.1 Tests from the new scenarios against the public `validateDashboard`, with fixture schemas only. A bug found is an `it.fails("BUG: ...")` test. (Ticked at archive: tester #686.)
- [x] 2.2 In `packages/evals/test`: the three `.wrong.json` answers still give `alias_shadows_column` with the old message, and the sweep of committed answers still gives none. (Ticked at archive: tester #686.)
- [x] 2.3 Scripted replay of the qwen run: rebuild attempt 1 of `shop-customer-order-totals` run 1 in the fixture (design 4), then the corrected answer. Assert the relation-key message on attempt 1, an ok result, and that a first answer with `cust_id` as alias is not offered by the message (it must not contain "alias"). Offline, no `debug-raw.jsonl` read. (Ticked at archive: tester #686.)

## 3. Closing

- [x] 3.1 `npx @fission-ai/openspec validate alias-shadow-relation-key --strict`, then archive after `alias-shadow-guard`. (Ticked at archive: archived in the chore(openspec) archive pull request.)
