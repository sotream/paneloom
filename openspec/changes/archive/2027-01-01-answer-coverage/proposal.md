## Why

When the chat asks which part of the data to use, the buttons do not say what each answer covers. A person who picks "Amounts without VAT" learns after the click, or never, that it stops in August (https://github.com/sotream/paneloom/issues/1305).

## What Changes

- The chat model can return, beside the options, the filter of each one. It never writes a number.
- Code checks the filters and counts rows and dates with read-only queries before the question is shown.
- A new component `ChatOption` shows the answer and, on a second line, what it covers: "2,096 of 3,044 rows, Jan–Aug".
- If a filter cannot be checked or counted, the question shows the plain buttons it shows today.

**Chat prompt text changes: a billed eval run is required** (estimate in the design; the owner starts it). No database migration: the counts go in the message's `detail`.

Independent of `unasked-filter-notes`, which ships first and covers the widget even when a question has no counts.

## Capabilities

### New Capabilities

- `answer-coverage`: counting the rows and dates of each answer.

### Modified Capabilities

- `chat-panel`: "Clarify" and the look of answers with a second line.
- `output-parsing`: the optional `rows` of a chat question.
- `model-prompt`: one line in the chat prompts.
- `prompt-builder`: new chat prompt versions.
- `eval-harness`: cases and a check.

## Impact

`packages/model` (`prompt.ts`, `parse.ts`, `chat.ts`, `types.ts`), `packages/backend/src/api/chat.ts` and one new file, `packages/design-system` (`Chat.tsx`, `chat.css`), a story, `packages/frontend` (`types.ts`, `chat/panel.tsx`), `packages/evals`, `docs/model.md`, `docs/design-system.md`. Up to four short queries before a question with such answers is shown.
