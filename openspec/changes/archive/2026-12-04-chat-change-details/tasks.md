Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, delta (spec only)

## 2. Implementation

- [x] 2.1 `packages/model/src/chat.ts`: `ChatChange` gains `type` (the catalog component name, typed from `componentNames`), set from the validated widget's `component` where the change is pushed; model tests for an added and a replaced widget (a `BarChart` replaced by a `LineChart` gives `LineChart`)
- [x] 2.2 `packages/backend/src/api/chat.ts`: `detailOf` adds `repaired: true` when the result's last trace attempt has a `chat-repair@` prompt id, for every outcome (a `message` gets `{ repaired: true }`); `type` is stored with `changes` as they come; backend tests with a fake provider: a first answer valid (no `repaired`), a first answer invalid and the repair valid (`repaired: true` in `GET` and in `POST` `assistant.detail`), a failed repair (nothing stored)
- [x] 2.3 `packages/design-system/src/Chat.tsx`: `ChatChangeRow` gains `type?`; `ChatSummary` draws as before
- [x] 2.4 `packages/frontend`: `types.ts` (`detail.changes[].type?`, `detail.repaired?`); `chat/model.ts` `summaryRows(m, dashboard)` takes the stored `type`, else the `component` of the widget with that id on the shown dashboard, else none, and ignores a stored value that is not a catalog name; `chat/panel.tsx` passes the dashboard and keeps `repaired` with the answer; unit tests for the three cases
- [x] 2.5 `docs/api.md` (the `GET`/`POST` chat rows: `type` and `repaired`), `CHANGELOG.md`
- [x] 2.6 `pnpm check`; look for orphaned `cli.js serve` processes after the run

## 3. Tests (tester agent, from the specs only)

- [x] 3.1 Black-box API tests for the scenarios of "A change carries its widget type" and "An answer fixed by the repair is marked" (the fake provider of the test setup, no billed run)
- [x] 3.2 Frontend tests for "The panel reads the widget type and the repair", including an older message without `type` whose widget is gone (covered by the implementation's unit tests; nothing new is drawn, so not observable black-box)
- [x] 3.3 A bug found is an `it.fails("BUG: ...")` test, reported back; no implementation code is changed by the tester (none found)
