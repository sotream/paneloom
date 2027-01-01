## 1. Model package

- [ ] 1.1 `types.ts`, `parse.ts`: an optional `rows` in the clarification of a chat turn, plain and wrapped form; a bad `rows` is dropped, not repaired. `generate` and `edit` keep refusing the key.
- [ ] 1.2 `chat.ts`: cut `rows.filters` together with the options when more than three come back; pass `rows` on in the result.
- [ ] 1.3 `prompt.ts`: the line of the `model-prompt` delta in `chat` and `chat-repair` where a question is allowed; the next chat ids in all four families; `PromptId`, `prompt-lines.ts` and the recorded hashes. If a bound is too small, move the bound, do not cut wording.

## 2. Backend

- [ ] 2.1 New `answer-coverage.ts`: check each filter list against the schema the turn used, then count with `withAsk` (read-only adapter, one deadline of 2.5 s for all). Apply value rules and row rules as `row-findings.ts` does.
- [ ] 2.2 `chat.ts`: for an outcome `clarify` with `rows`, count before the message is stored and put `coverage` in `detail`. `rows` itself is not stored or returned.
- [ ] 2.3 Unit tests for each scenario and failure; one integration case. OpenAPI text and `docs/api.md`.

## 3. Design system and chat

- [ ] 3.1 `ChatOption` from Figma 1137:23906 in `Chat.tsx` and `chat.css`, existing tokens only; `ChatOptions` stacks them when the options have coverage. Stories: default, hover, focus, a long label that wraps, dark.
- [ ] 3.2 `chat/panel.tsx`: the coverage text from the facts, in `messages.ts`; the pick sends the first line.
- [ ] 3.3 Compare with the screens 1137:23946 and 1137:24025 at 340 px, light and dark.

## 4. Evals

- [ ] 4.1 Chat cases on the billing seed: a mix of bases returns `rows` whose filters select the two bases and all rows; a question about a measure returns none. Add the check and the scripted answers.

## 5. Measure and document

- [ ] 5.1 **Stop: ask the owner to start the billed run.** Then run it, compare, explain every failed case and commit the record under `docs/eval-runs/`.
- [ ] 5.2 Update `docs/model.md` and `docs/design-system.md`.
- [ ] 5.3 Run the `verify` skill and `pnpm -r typecheck`.
