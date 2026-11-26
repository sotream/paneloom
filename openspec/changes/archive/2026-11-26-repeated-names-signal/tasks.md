The owner approved this change on 2026-11-25: the eval signal only, as a signal that never fails a run (`design.md`, "Decided by the owner"). Each part is one commit on its own branch, squash merged:
1. the implementer's pull request (section 1);
2. the tester's (section 2).

Rules for every part:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Everything here runs with the scripted provider on a throwaway local PostgreSQL bound to 127.0.0.1.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.
- Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.

## 1. Signal and report (implementer)

- [x] 1.1 `packages/evals/src/runner.ts`: in execute mode, after the checks of a judged run (not an errored one), for each `DataTable` and `BarChart` of the outcome, build the extra query of design 2 (name dimensions only, key from `schema.relations` else `id`, skip when the key is already a dimension of the same table reference, a fresh alias per added key, no `limit`, no `orderBy`), compile it with the case's adapter and schema, run it with `defaultLimits`, and count the labels on more than one row. A compile or execute error is caught and gives no signal. A run with any count above 0 is a merged run.
- [x] 1.2 `packages/evals/src/report.ts`: `CaseResult` gains `mergedNames?: number` (merged runs, present only above 0, summed over the runs like `passedRuns`). `toMarkdown` ends, only when some case has it, with a blank line, `## Merged names` and ``- `<case id>`: <n> of <runs> runs merge rows that share a label`` per such case in report order (`eval-harness` "Merged names in the report").
- [x] 1.3 No change to checks, outcomes, `summary`, `compare`, the eval gate, the prompts, the cases or the scripted answers.
- [x] 1.4 One integration test in `packages/evals/test` (execute mode, shop seed): the `.wrong.json` answer of `shop-customer-order-totals` gives `mergedNames` 1 and the same outcome and checks as before; the scripted answer gives none.
- [x] 1.5 Run the scripted provider in execute mode over all committed cases once (`test:integration` and `test:aw`). List in the pull request body every case that gets `mergedNames`; each is a finding for the owner, not something to fix in this change.
- [x] 1.6 `docs/model.md`: one line on `mergedNames` where the report fields are described. A `CHANGELOG.md` entry.
- [x] 1.7 `pnpm check`, `pnpm build`, and evals `test:integration` and `test:aw` through `heavy.sh`.

## 2. Tester (black-box, from the specs only)

- [x] 2.1 From `specs/` of this change only, without reading the implementation diff: a test for each scenario of "The merged-names signal" and "Merged names in the report". Use the committed scripted and `.wrong.json` answers; for "A category is not a name", "A failing extra query" and "One merged run of five", use scripted answers written in the test (a failing extra query can name a key the seed does not have through a copied schema). A found bug is an `it.fails("BUG: ...")` test. (Ticked at archive: tester #668.)
- [x] 2.2 A test that a report with `mergedNames` holds no customer name, value, table or column name of the case in `report.json` or the markdown. (Ticked at archive: tester #668.)
- [x] 2.3 Run the new tests and the evals `test:integration` on a throwaway PostgreSQL; free runs only. (Ticked at archive: tester #668.)
