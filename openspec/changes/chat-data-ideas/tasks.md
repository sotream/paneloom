## 1. This change

- [ ] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; no prompt text change (`packages/model` untouched); no write path to a source; Figma is read-only, her text is the authority.

- [ ] 2.1 Frontend `chat/model.ts`: a pure function for "is this a question about what data there is" (the closed list, with "what can I ask", "what can I build", "what can you show") and for the ideas to show (suggestions minus widget titles, at most three); unit tests
- [ ] 2.2 Frontend `chat/panel.tsx`: `ChatOptions` under the latest text answer to such a question, for an editor, while no turn runs; a click sends it as a message; the suggestions read (as the start screen does); none left or a failed read, no buttons
- [ ] 2.3 Frontend dashboard header: the source's name in the meta row is a link to `#/sources/<id>`, underline on hover and focus, plain text when the source is not among the person's sources
- [ ] 2.4 `docs/ui.md`, `CHANGELOG.md`; `pnpm check`

## 3. Tests (tester agent, from the specs only)

Every brief: `pnpm -r typecheck`; a clean build before browser runs; run ALL backend `tester-*.integration.test.ts` files (not only a new one) and the frontend suites with `A11Y_BROWSER` set, which skip silently without it; look for orphaned `cli.js serve` processes.

- [ ] 3.1 Ideas: up to three after each phrase of the list, minus a widget titled the same, none for another question, none for a viewer, none under an older answer, gone after a click and after any sent message, back after a reload while latest, no buttons on a failed suggestions read
- [ ] 3.2 A click sends the idea as a message with the usual scope and version, and shows the answer
- [ ] 3.3 The header link: target, underline only on hover and focus, keyboard focus, plain text for a viewer without `use`, no meta row on the start screen
- [ ] 3.4 The prompts did not change (prompt text and golden files byte-equal); no model call is made for the ideas
