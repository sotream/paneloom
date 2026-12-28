## 1. Waiting canvas

- [ ] 1.1 `packages/frontend/src/chat/panel.tsx`: report "unanswered question" (see `design.md`) through a new callback prop.
- [ ] 1.2 `screens/Dashboard.tsx`, `screens/start-screen.tsx`, `messages.ts`, `ui/ui.css`: in that state `IdeaCanvas` shows the illustration and "Answer in Ask AI, and your first widget will appear here." (`body`, `text-subtle`), no heading, no cards. Tests.

## 2. Change source

- [ ] 2.1 `chat/panel.tsx`, `messages.ts` (drop `sourceLine`), `packages/design-system/src/Chat.tsx` and `styles/chat.css`: the row holds the button only, `margin-left: calc(-1 * var(--space-2))`; update the story and tests that read "Source: ".
- [ ] 2.2 `packages/design-system/src/SearchableSelect.tsx`: `chevron-down` at the right of the `button` trigger; accessible name stays "Change source".

## 3. Menu labels and scrollbars

- [ ] 3.1 `packages/design-system/src/MiddleText.tsx` (two-line form) and `styles/combobox.css`: break at spaces first. Storybook layout check with "Importer sales net gross 27-12-2026".
- [ ] 3.2 Design-system CSS: `color-scheme` by `data-theme`, thin scrollbars for `*`. Check the chat, inspector, a menu and a page in Dark on a light system.

## 4. View data

- [ ] 4.1 `packages/design-system/src/page-table.ts`: a column may set no 280 px cap. `packages/frontend/src/screens/SourceOverview.tsx`, `ui/index.tsx` (`Table`), `ui/ui.css`: widths as in `design.md`; remove `wide` and `.pl-table-frame--wide` if unused. Tests with short and long samples.

## 5. Check

- [ ] 5.1 `docs/ui.md`. Run the `verify` skill, including the tester suites for the start screen, the chat source change and View data.
