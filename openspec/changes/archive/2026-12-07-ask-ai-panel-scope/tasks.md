Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run. This is part 3 of 3 of #867; the three can be built in any order.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [x] 2.1 Backend: a nullable `base_version` on the user messages of the chat table (a migration; the route stores the request's `baseVersion`); `widget` `{ title, type }` derived on read in `GET .../chat` and in `POST` `user` (current version, else the version it was sent on, else the newest version at or before the message's time, else none); the title by "A row title names the widget"; the model's history unchanged; the API document and the `api-contract` test follow. `pnpm -r typecheck`.
- [x] 2.2 Design system, `ScopeChip`: type glyph 16, title, ×; the glyph and title are one button (`onOpen`); hover border `text-muted`; `ChatPanel` `showScope`; the 12 px glyph and the one caption line (author, " · ", widget) for `ChatMessage`; the type-to-icon map in one place; stories. `pnpm -r typecheck`.
- [x] 2.3 Design system, the marks: the `ChatWorkingDots` of `ask-ai-panel-states` (add it here if that change is not built yet) on a `surface-default` plate (radius 5, padding 3) in the corner of the strip button and of the sheet button, the unread dot unchanged; still under reduced motion; stories. `pnpm -r typecheck`.
- [x] 2.4 Frontend: the scope carries its widget type; a chip click scrolls the canvas to the widget; the scoped message and the caption line in `chat/panel.tsx` and `chat/model.ts` (the author line replaced); unread also for an error that arrived while collapsed; the working dots while a turn runs; view only (no Undo, removal button, options, Retry; rows and "Version N" stay). `pnpm -r typecheck`.
- [x] 2.5 `docs/design-system.md`, `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run.

## 3. Tests (tester agent, from the specs only)

- [x] 3.1 Chip: the glyph per type, the title, ×; a click on the glyph and on the title scrolls and keeps the selection; the hover border `text-muted`; the placeholder; the chip goes with no message when Undo, History or a removal takes the widget; a running request keeps its widget when the selection changes; an add-widget request with a selection answers with the text and no extra button.
- [x] 3.2 Backend: `widget` with a live widget, with a removed widget (from the version it was sent on), with no version to read (no `widget`), with no `widgetId`; the model's history has no `widget`; a message stored before the change.
- [x] 3.3 Bubble: the caption line "Olena · ▤ Revenue by country"; own message with a widget (no name, no separator); a message sent with an access token shows its name; no line when there is nothing.
- [x] 3.4 Collapsed: the working dots while a turn runs, the still dot after an answer and after an error, and not after Stop; the working mark (three 4 px dots on a plate, still under reduced motion) and the unread dot (one 8 px dot) share the corner and differ by shape (also on the sheet button under 1024 px); the dot goes when the panel opens.
- [x] 3.5 View only: the line stays, rows scroll and peek, "Version N" opens the Version history, and no Undo, removal button, options, Retry or "Send again".
- [x] 3.6 Run the browser suites with A11Y_BROWSER set; `pnpm -r typecheck`; look for orphaned `cli.js serve` processes.
