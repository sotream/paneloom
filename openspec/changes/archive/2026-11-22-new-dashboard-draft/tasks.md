The implementation starts only after the owner approves this change. Frontend only: `POST /api/v1/dashboards` already requires `{ sourceId, dashboard }` and stores the document's title, and the chat already posts to `POST /api/v1/dashboards/:id/chat`, so there is no backend task. The look of the source states, the picker, the chip and the two texts left open come from the Designer in #523; until then the existing components are used and the texts are placeholders marked in the code.

## 1. Draft (frontend)

- [x] 1.1 `screens/Dashboard.tsx`: `#/dashboards/new` no longer creates on open; it holds a draft (title, source, message) in memory. The first send stores it with `createDashboard(sourceId, emptyDashboard(title.trim() || "Untitled dashboard"))`, posts the message to the stored dashboard's chat and replaces the address with `#/dashboards/<id>`; a failed store keeps the draft, the title and the message and shows the error in the chat; a failed chat answer after the store is shown as for any message
- [x] 1.2 One `POST` per draft: the send button is disabled as while a turn runs from the first send until the store answers; New dashboard on a draft keeps it
- [x] 1.3 A tab-memory holder (a module variable, not browser storage) for the unsent message and the typed title: filled when the draft is left, read by the next draft, cleared on the first send; a reload starts empty
- [x] 1.4 `screens/dashboard-header.tsx`: on a draft no ⋯ button, and the title is a text field (empty, placeholder "Untitled dashboard", the title limit); no "Draft" or "unsaved" mark
- [x] 1.5 `new-dashboard.tsx`: remove the busy state (`setCreating`, `useCreating`, the spinner) and the write of `paneloom.chat.source`; the source card's Create dashboard passes its source to the draft in memory

## 2. Source of a draft (frontend)

- [x] 2.1 `chat/model.ts`, `chat/panel.tsx`: no default from `paneloom.chat.source`; a source is chosen only from a source card or when the picker lists exactly one; the remembered source only orders the picker (first, not chosen) and is written when a dashboard is stored or moved; an unknown remembered id is ignored
- [x] 2.2 No source chosen: the message box disabled (a carried message stays shown), the picker the primary element, the send tooltip's no-source reason first in `sendDisabledReason` (`packages/design-system` `Chat.tsx`, from `chat-send-disabled`; a design-system change, so the owner decides whether the Designer or the Engineer makes it)
- [x] 2.3 No source at all: "Add source" in the picker for an admin, opening a modal with the Connect dialog and Upload CSV of the Sources page; the added source is chosen in the draft and stays in Sources; an editor sees the "Ask an admin…" line and no Add source
- [x] 2.4 The chosen source as a chip in the composer on drafts and stored dashboards, in place of the "Source: <name>" line; the empty state's saved-with-the-first-request note on a draft
- [x] 2.5 Unit tests for the draft, the first-request store, the tab memory, the source default and the picker order; `pnpm check`

## 3. Tests (tester)

- [x] 3.1 Black-box tests from this change's scenarios (API calls counted on the wire, the address and history, the list after leaving a draft, browser storage after a reload, roles with and without sources), written from the specs only
