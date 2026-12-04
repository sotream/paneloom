Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, delta (spec only)

## 2. Implementation

- [ ] 2.1 `packages/backend/src/api/chat.ts`: the `propose_remove` detail stores `{ id, title, type }` per widget, `type` from the dashboard document; backend tests with a fake provider (stored, returned by `GET` and `POST`)
- [ ] 2.2 `packages/frontend`: `types.ts` (`detail.widgets[].type?`); `chat/model.ts` fills the removal rows' type like the change rows (stored, else dashboard, else none); unit tests incl. an older proposal whose widget is gone
- [ ] 2.3 `docs/api.md`, `CHANGELOG.md`
- [ ] 2.4 `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Black-box API tests for "A removal proposal carries its widget types"
- [ ] 3.2 Frontend tests for the modified panel requirement
