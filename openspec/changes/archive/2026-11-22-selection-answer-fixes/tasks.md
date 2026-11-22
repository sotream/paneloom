## 1. Spec

- [x] 1.1 This change; `table-selection` deltas edited in place (validated selection, `select@2`, the case row); `eval-and-parse-fixes` debug-raw record; `npx @fission-ai/openspec validate selection-answer-fixes --strict`

## 2. Model

- [x] 2.1 `parseSelection` uses the one JSON object of a `prose_around_json` answer (`parseModelOutput` option `proseAround`, off for every other call); tests with the recorded answer, two objects, no object, and step 2 unchanged; a flow test with `via` `model`
- [x] 2.2 `select@2`: the line against prose in the selection system message, `selectionPromptVersions.select` 2, `PromptId` gains `select@2`; a test that removes the line and compares with the hashes of `select@1` recorded from `main`; `select@1` to `select@2` in the flow, the eval runner and the tests

## 3. Validator

- [x] 3.1 The `type_mismatch` message of a `date` or `timestamp` value names ISO 8601; tests

## 4. Evals

- [x] 4.1 `ent-shipments-by-carrier` and `ent-fallback-timeout`: `result_values` by code or by name (`any_of`), counts verified on the seed; `any_of` skipped when its holding alternative is skipped; execute-mode tests for the name on the base tables and on the view, and for wrong counts

## 5. Docs

- [x] 5.1 `docs/model.md` (`select@2`, prose rule, `any_of`), `docs/catalog.md` (the date message)
