Spec first, then the code in its own commit. No AI attribution. Run `pnpm -r typecheck` (vitest does not typecheck). The tester group is black-box and written from the spec only; do not edit `tester-*` files. No billed model call in any test: use the fixtures and the stub model.

## 1. Spec

- [ ] 1.1 This change: proposal, design and the deltas of `chat-panel`, `dashboard-start-screen`, `form-components`, `icon-catalogue`, `controls`

## 2. Implementer tasks

Order: 2.1, 2.2, then 2.3 to 2.5, then the rest.

- [x] 2.1 `packages/model/src/suggestions.ts`: option `all` of `suggestPrompts` (every table, every measure / category, dedup by lower-case text, main table first, cap of four only without `all`). Reuse `rowsWord`, `inside`, `humanColumn`; do not write a second generator. `packages/model/test/chat.test.ts`: the "More than four", "Two tables" and "The same texts as the cards" scenarios, and "default unchanged".
- [x] 2.2 `packages/backend/src/api/chat.ts`: `GET /api/v1/sources/:id/suggestions?all=true` (default unchanged, same `use` check and errors). Backend test; the OpenAPI/`docs/api.md` line.
- [x] 2.3 Icons: `LightbulbIcon` (`icons.tsx` through `withGesture`, Lucide 1.72.0 `lightbulb`), its entry in `ICON_CATALOGUE`, the rules in `styles/icon-motion.css` (hover inside `@media (hover: hover)`, `animation: none` under reduced motion and when `:disabled` / `aria-disabled`), a story row on `Foundations / Icons` and `Motion / Icon gestures`, and the row in the motion table of `docs/design-system.md`. Keep `layout-grid` in the chat summary rows.
- [x] 2.4 `packages/design-system`: `IdeasMenu` from `ComboboxMenu`, `MenuSection` and `MenuMessage` (the `SelectMenu` surface without the search row; reuse the popup's custom property for 256 px, the top layer and the menu motion; place above the anchor, flip below under the rule). Row icons `HashIcon`, `ChartLineIcon`, `ChartBarIcon`, `Table2Icon` (existing exports). `MessageBox`: props for the ideas state (`ideasOpen`, `activeId`, `listboxId`), the ARIA attributes only while rows show, `sendDisabledReason` gets "Pick an idea" and the button stays `aria-disabled`; the Ideas `IconButton` in the `leading` area (next to the source trigger on the start screen). `Chat.tsx` `ChatOptions` unchanged; add the ghost "More ideas" `Button` with `LightbulbIcon`.
- [x] 2.5 A hook in `packages/frontend/src/chat/` (one file, e.g. `ideas-menu.ts`): token detection (start or after whitespace, to caret or first whitespace, no paste), matching (word start, case and accents folded), key handling (arrows with wrap, Enter, Esc with `stopPropagation`, Tab, IME), pick (replace token, caret, no send, 2000 limit), the once-per-source request of `?all=true` and its loading / error / empty states, the "unedited idea" memory shared with the idea cards. Used by `panel.tsx` and `screens/start-screen.tsx`; no second implementation.
- [x] 2.6 Placeholders: "Ask for a change, or type / for ideas" in `panel.tsx` and "Describe the dashboard you want, or type / for ideas" (`CHAT_NEW_PROMPT` in `messages.ts` and the start screen); the scoped and open-question placeholders stay.
- [x] 2.7 The clarifying question with no options: up to three source ideas as `ChatOptions` plus "More ideas"; reuse the rule and the helper of "Ideas under an answer about the data". Model options win.
- [x] 2.8 Implementer tests (unit): the hook (trigger cases, matching cases, picks with text before and after, limit), `sendDisabledReason`, `IdeasMenu` (sections, flat list, message, ARIA attributes), the catalogue test, the docs test.
- [x] 2.9 Storybook (`packages/storybook/stories`): `IdeasMenu` stories of the spec (sections, flat, no match, loading, long row, 30 rows, 340 px and 320 px), `MessageBox` with the menu open and the Ideas button, the clarifying question with "More ideas", all in light and dark.
- [x] 2.10 The layout check (`packages/storybook/layout/run.ts`) for the stories above: the menu inside the viewport at 320 and 340 px, no horizontal scroll, the list at most 256 px, rows one line; and the a11y check (axe) for light and dark with no new allowlist entry.
- [x] 2.11 `pnpm -r typecheck`, `pnpm check`, the scoped test tiers of the changed packages, the Storybook layout and a11y suites, and the tester browser suites with `A11Y_BROWSER` (they skip silently without it) are green.

## 3. Black-box tester tasks

From the spec only; no source reading. Servers and fixtures as in the standing tester notes. Bind to 127.0.0.1, stop what you start, and check for an orphan `cli.js serve` after the run.

- [ ] 3.1 Browser, trigger: "/" in an empty field, after a space, after a line break opens the menu; "revenue/cost", a pasted "/rev" and "http://x" do not; a space after the query closes it; the caret moved back into "/rev" reopens it; Escape or Tab then more typing keeps it closed; the Ideas button inserts "/" (with a space after a word) and opens it, with focus and caret in the field.
- [ ] 3.2 Keyboard: ArrowDown / ArrowUp (wrap, caret does not move), Enter picks and does not send, Enter with the menu closed sends, Shift+Enter does not pick, Escape closes and keeps the text and does not collapse the panel or close the sheet (and with the menu closed it still does), Tab closes and moves on; a click picks and focus stays in the field.
- [ ] 3.3 Matching and order: the sections Numbers, Trends, Breakdowns, Tables with an empty query; the flat list for "/am", "/rev", "/month"; no match for "/mount" and "/xyz" with the message "No ideas match “xyz”. Enter sends it as typed."; the order is stable while typing; a source with 14 bar ideas shows all of them and the list scrolls at 256 px.
- [ ] 3.4 Pick: text before and after the token stays, the caret is after the inserted text, the field is not sent; a pick into an empty field then a source change on a draft clears the field; a pick into other text does not.
- [ ] 3.5 Send: with rows shown the send button is `aria-disabled` with the tooltip "Pick an idea" and a click does nothing; with "No ideas match" and after Escape it is active and sends "/xyz" and "/rev" as typed.
- [ ] 3.6 a11y tree (`aria-activedescendant` equals the active option's id, listbox "Ideas", groups, `aria-selected` on one option, attributes absent when closed or on a message), light and dark, reduced motion (no `transform` animation on the menu or the bulb), 340 px panel, 320 px window and the sheet (menu inside the viewport, no horizontal scroll, ellipsis).
- [ ] 3.7 Network: open the menu, type, pick, send nothing; the only request is `GET …/suggestions?all=true`, once per source and again after a source change; no request to the chat or the model; the default `GET …/suggestions` still answers at most four with one per type.
- [ ] 3.8 Empty and failure cases: a source with no usable column and a failing request show "No ideas for this source. Enter sends it as typed." with no error; while loading "Loading ideas…" shows.
- [ ] 3.9 Clarifying question with no options: three source ideas and "More ideas"; a click sends; "More ideas" opens the menu; with model options only those show. Placeholders in each state. The chat summary row "6 widgets" still has `layout-grid`.

## 4. Checks

- [x] 4.1 `npx --offline @fission-ai/openspec@1.16.0 validate ask-ai-ideas-menu --strict` passes.
