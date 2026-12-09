## 1. Backend

- [x] 1.1 `packages/backend/src/api/chat.ts`: one function decides the title of an unscoped `changes` answer by the three cases of "The dashboard's name is set once by AI"; the stored version and the returned `dashboard` carry the decided title; the placeholder is one shared constant; a dropped title with no widget in the answer becomes an `outcome` `message` with the fixed text, no version
- [x] 1.2 `packages/backend/src/api/dashboards.ts` (revert): the new version takes the current title; `undoTurn` (optional boolean, no other key) honoured only for a current `edit` version and `toVersion` = version - 1, taking its title unless it is the placeholder; `openapi.ts`
- [x] 1.3 Check that the widget edit route (`generate.ts`) and `PUT /dashboards/:id` keep their title rules unchanged

## 2. Frontend

- [x] 2.1 `ChatPanel` Undo sends `undoTurn: true` (`api.revert`); the page shows the title from the answer of the chat and of the revert
- [x] 2.2 History Restore and "Undo last change" send no `undoTurn`

## 3. Prompt (owner approved 8 Dec)

- [x] 3.1 Implementer: replace the sentence in the unscoped chat prompt (`packages/model/src/prompt.ts`) as in the `model-prompt` delta; update the golden lines of the prompt tests and the prompt version tables, coordinated with the prompt edits of `widget-rows` (same `Changes:` line)
- [ ] 3.2 Orchestrator: one full eval run (Haiku + Sonnet, about 6 USD) shared with `widget-rows`, after both are implemented; the implementer does not run it

## 4. Tests and checks

- [x] 4.1 Unit and integration tests for the scenarios of the three deltas
- [ ] 4.2 Tester: a black-box suite for the same scenarios (a named draft stays after the first widget, rename by asking, Restore, Undo of a rename and of the first turn, a duplicate), run with the tester's browser suites
- [x] 4.3 `pnpm -r typecheck`, lint, unit tests, Storybook build

## 5. After merge

- [ ] 5.1 Remove the worktree and the branch after merge
