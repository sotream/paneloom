## 1. This change

- [x] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; no write path to a source; no prompt text change (`packages/model` prompts and `prompt-builder` untouched); Figma is read-only, her text is the authority.

- [x] 2.1 Frontend inspector (`canvas/inspector.tsx`, the Edit tab): the line and the ghost `m` "Remove widget" with `trash-2`, last, for every type; the `confirm` Dialog with `Remove “<title>”?`, the text, the alert sentence (from the dashboard's alerts by `widgetId`), Cancel and a primary "Remove widget"; the save through `withoutWidgets` and `saveDashboard` (no `change`); close the dialog and the inspector, clear the selection; the error `Notice` and the `409` reload
- [x] 2.2 Frontend chat panel (`chat/panel.tsx`): a removal proposal shows no answer text, only rows and the button
- [x] 2.3 Backend `api/chat.ts`: with `widgetId`, a message that is only a removal request (the list of the design) is stored as a `propose_remove` for that widget and answered without a model call; the `chat` audit entry, the rate limit and the widget types as for any proposal; tests of the rule (the words, longer messages go to the model, no selection)
- [x] 2.3a Backend `api/chat.ts`: a scoped `message` answer whose text mentions the selection (a word "selected" or "selection") is stored and answered with the fixed sentence of the design; nothing else is replaced; tests of the rule
- [x] 2.4 If the implementer finds that the manual removal needs an API change, stop and say so; otherwise none
- [x] 2.5 `docs/ui.md`, `CHANGELOG.md`; `pnpm check`

## 3. Tests (tester agent, from the specs only)

Every brief: `pnpm -r typecheck`; a clean build before browser runs; run ALL backend `tester-*.integration.test.ts` files (not only a new one) and the frontend suites with `A11Y_BROWSER` set, which skip silently without it; look for orphaned `cli.js serve` processes.

- [ ] 3.1 The button: last and under a line on the Edit tab of every widget type, ghost `m`, `trash-2`, absent for a viewer
- [ ] 3.2 The dialog: title with curly quotes, text, 1 and 2 alerts, Cancel / Escape / scrim keep everything, focus on Cancel, the primary button; the save is one `PUT` with `baseVersion` and no `change`; the stored version, the closed rows and the Filter rule equal those of the chat's removal; inspector closed and no chip; a `409` and a `500`
- [ ] 3.3 Undo: the removal appears in Version history, and restoring the version before brings the widget back
- [ ] 3.4 Chat with a selection: "delete", "remove it", "hide this widget please", "remove <title>" give one row and "Remove 1 widget" with no model call and no version change until pressed; "remove the legend" goes to the model; adding or changing another widget is refused with the fixed sentence; record what the model answers for another widget, adding, and a removal in another language, and whether each refusal is replaced (the recognition is a wording heuristic: report any miss to the owner, do not change the prompt); "Hide the zero rows" is not replaced
- [ ] 3.5 No repeated-request sentence in any removal proposal, selected or not; older proposals keep rows without a button
- [ ] 3.6 The prompts did not change (the prompt text of `model-prompt` and the golden prompt files are byte-equal)
