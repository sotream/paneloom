## 1. Model

- [x] 1.1 `packages/model/src/prompt.ts`: export `chatRoom` (design E1) and apply it in `buildPrompt` for unscoped `chat` and `chat-repair`. Do not touch any prompt string. Tests in `packages/model/test`: a dashboard under 3 000 characters builds the same messages as before; the 24-widget, 21-column case and its repair keep all columns; history and previous answer are shortened in that order.
- [x] 1.2 `packages/model/src/chat.ts`: end with `prompt_too_large` instead of sending a prompt with `stats.tablesIncluded === 0` (first, step 2 and repair; design E2). Test with a fake provider.
- [x] 1.3 `packages/model/src/chat.ts`: leave out new widgets past `layoutRules.maxWidgets`, keep valid new widgets (design E3), compose the texts of `specs/chat-panel/spec.md`, add `dropped` to the `changes` result; at 24 with nothing else to change, return outcome `message`. Tests for every scenario of those two requirements.
- [x] 1.4 `packages/evals/src/runner.ts`: a result with `dropped > 0` is a failed case; one test.

## 2. Backend

- [x] 2.1 `packages/backend/src/api/chat.ts` (`detailOf`): store `room`; store no `repaired` when `dropped > 0`. Route test. Add `room` to the chat message in `docs/api.md`.

## 3. Frontend

- [x] 3.1 `packages/frontend/src/messages.ts` (`modelFailure.prompt_too_large`) and `chat/model.ts` (`modelFailureOf`: no Retry). Test in `test/chat-model.test.ts`.
- [x] 3.2 `chat/model.ts` (`selectionLine`: null when `total < 2`). Test.
- [x] 3.3 `types.ts` (`detail.room`) and `chat/panel.tsx`: the room line as a `ChatNote` after the repair line. Test.

## 4. Docs and checks

- [x] 4.1 `docs/model.md`: the chat budget paragraph and the Ollama note (a chat prompt can be 39 000 characters).
- [x] 4.2 Run the `verify` skill; confirm the prompt hash tests pass unchanged.
