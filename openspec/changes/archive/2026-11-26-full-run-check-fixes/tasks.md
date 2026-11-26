Implementation starts only after the owner approves this change. Order, each part one commit on its own branch, squash merged: the implementer (1), the tester (2), the closing (3).

Rules for every part: no AI attribution in a commit or pull request; no real credential, test values only, never read `.env` files; no billed run (this change has none); prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Validator, checks and cases (implementer)

- [x] 1.1 `packages/catalog/src/validate.ts`, the alias rule (`shadows`): skip the reference when `table` names a join, `field` is `id` and the alias is the join name (its `as`, else its table) plus `_id`, all compared lowercased (design 1). Nothing else of the rule or its messages changes.
- [x] 1.2 `packages/catalog/src/issues.ts`: the `unknown_key` message for the key `assumptions` directly under a widget's `props`, word for word `Move "assumptions" out of "props": it is a key of the widget, beside "query" and "layout".`; every other key keeps `Unknown key "<key>".`.
- [x] 1.3 `packages/evals/src/checks.ts`: `result_values` `extraColumns` (with `anyColumnOrder` only; design 3), and `uses_table` judges the widgets that are not Filters (design 4). The case lint rejects `extraColumns` without `anyColumnOrder`.
- [x] 1.4 The four case files of "Cases after the full run of 25 November", nothing else in them.
- [x] 1.5 Unit tests with the fixtures of the scenarios written in the test files (never read from a scratch directory or a `debug-raw.jsonl`). The sweep of committed scripted answers and alternatives still validates, and the three `.wrong.json` answers of `alias-shadow-guard` still fail with `alias_shadows_column`. Non-tester tests that pin the old behaviour are brought along, smallest change, each listed in the pull request body.
- [x] 1.6 `docs/catalog.md` (the alias row and the new message), a `CHANGELOG.md` entry under `[Unreleased]`.
- [x] 1.7 `pnpm check` and `pnpm build`; evals `test:integration` through `heavy.sh` on a throwaway PostgreSQL bound to 127.0.0.1 (the case changes run there in execute mode). Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report. (Ticked at archive: #700 (evals `test:integration` 93/93); the two tester pins it left red were updated by #702.)

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff: a test for each MODIFIED and ADDED scenario, with its fixtures rebuilt from the scenario text. That covers the self-join, its near misses, the original bug, the props message and its repair, `extraColumns` with its lint, `uses_table` with Filters, the four cases with the answers of the billed run in execute mode, and the wrong answers. (Ticked at archive: tester #702.)
- [x] 2.2 Bring the tester files that pin the old `uses_table`, the old `unknown_key` message or the old case checks to the new behaviour. (Ticked at archive: tester #702.)

## 3. Closing

- [x] 3.1 The next full billed run (not part of this change) reports these cases; no rerun is due for this change. (Ticked at archive: not part of this change, nothing to run.)
- [x] 3.2 Archive the change (`openspec archive full-run-check-fixes`) after `alias-shadow-guard` and then `alias-shadow-relation-key`, whose requirement this change modifies. Before that, check that no other change has modified it; if one has, rebuild the MODIFIED text on it. (Ticked at archive: archived in the chore(openspec) archive pull request.)
- [x] 3.3 Remove the worktree and the branch of each merged pull request. (Ticked at archive: done at archive.)
