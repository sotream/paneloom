Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, delta (spec only)

## 2. Implementation

- [x] 2.1 `packages/backend/src/api/chat.ts`: the `propose_remove` detail stores `{ id, title, type }` per widget, `type` from the dashboard document; backend tests with a fake provider (stored, returned by `GET` and `POST`)
- [x] 2.2 `packages/frontend`: `types.ts` (`detail.widgets[].type?`); `chat/model.ts` fills the removal rows' type like the change rows (stored, else dashboard, else none); unit tests incl. an older proposal whose widget is gone
- [x] 2.3 `docs/api.md`, `CHANGELOG.md`
- [x] 2.4 `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [x] 3.1 Black-box API tests for "A removal proposal carries its widget types" (#815)
- [x] 3.2 Frontend tests for the modified panel requirement (the implementation's unit tests in #814; nothing new is drawn, so not observable black-box)
