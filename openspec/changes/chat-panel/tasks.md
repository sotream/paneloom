## 1. Backend and model

- [x] 1.1 Check the validator and the store accept a dashboard with no widgets; change them if not
- [x] 1.2 Migration and routes `GET`/`POST /dashboards/{id}/chat`; stale base `409 version_changed`; caps
- [x] 1.3 The turn in `packages/model`: prompt, the four outcomes, one repair, scope to a widget
- [x] 1.4 Eval cases (add, replace selected, clarify, refuse, propose_remove) and the offline checks; the billed run stays with the lead under the existing cap (10 USD, Haiku only, stop at 8); the implementer never runs billed evals

## 2. Frontend

- [x] 2.1 The panel: states (new, idle, thinking, error), the log, the log with steps, summary, Undo and row hover, option buttons for clarify, the box (8 lines, inside send button, source under it), the scope chip above the box, collapse to 48 px
- [x] 2.2 `#/dashboards/new` creates the empty dashboard and focuses the panel; the source select and column-based suggestions
- [x] 2.3 Layout: panel on the left (340 px), canvas, inspector on the right with the 960 px overlay rule and `shadow-popover`; the sheet under 1024 px
- [x] 2.4 Remove the Build form and the inspector's Refine field (History stays); Undo for a turn; `propose_remove` with Apply

- [x] 2.5 Motion: message fade + 4 px rise (base, enter), the step dot, collapse (slow, standard), reduced motion keeps only opacity at fast

## 3. Docs and closing

- [x] 3.1 `docs/ui.md`, `docs/api.md`, `docs/model.md`, `docs/security.md`, `CHANGELOG.md`
- [x] 3.2 Layout check covers panel open, collapsed and with the inspector; `pnpm check`, `pnpm build`, a11y pass
