## 1. Backend and model

- [ ] 1.1 Check the validator and the store accept a dashboard with no widgets; change them if not
- [ ] 1.2 Migration and routes `GET`/`POST /dashboards/{id}/chat`; stale base `409 version_changed`; caps
- [ ] 1.3 The turn in `packages/model`: prompt, the four outcomes, one repair, scope to a widget
- [ ] 1.4 Eval cases (add, replace selected, clarify, refuse, propose_remove) and the offline checks; the billed run is the owner's

## 2. Frontend

- [ ] 2.1 The panel: states (new, idle, thinking, error), the log, the box, the scope chip, collapse to 48 px
- [ ] 2.2 `#/dashboards/new` creates the empty dashboard and focuses the panel; the source select
- [ ] 2.3 Layout: panel + canvas + inspector with the 960 px rule; the sheet under 1024 px
- [ ] 2.4 Remove the Build form and the inspector's AI field; Undo for a turn; `propose_remove` with Apply

## 3. Docs and closing

- [ ] 3.1 `docs/ui.md`, `docs/api.md`, `docs/model.md`, `docs/security.md`, `CHANGELOG.md`
- [ ] 3.2 Layout check covers panel open, collapsed and with the inspector; `pnpm check`, `pnpm build`, a11y pass
