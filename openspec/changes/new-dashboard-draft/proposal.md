## Why

Issue #541: every press of New dashboard stores a new empty dashboard (`POST /api/v1/dashboards` runs as soon as `#/dashboards/new` opens), so repeated presses leave identical empty "Untitled dashboard" entries in the list. The new dashboard also starts on the last used source, which can silently put a dashboard on the wrong data, or on a source the person no longer has access to.

The Engineer proposed a draft held in the browser and stored by the first chat request. The Designer agreed (comment of 2026-11-21 on #541), answered the three questions and added two product decisions on the draft's source. This change encodes all of them.

## What Changes

- **A draft until the first request.** `#/dashboards/new` shows a draft held in the page's memory; nothing is stored and it is never listed. The first chat request stores it (`POST /api/v1/dashboards` on the chosen source, with the draft's title), sends the request to the stored dashboard's chat and replaces the address with `#/dashboards/<id>`. Leaving a draft stores nothing. New dashboard on a draft keeps that draft. A failed store shows the error in the chat and keeps the typed message. Dashboards already stored empty stay as they are.
- **Header on a draft.** No ⋯ "Dashboard actions" button until the dashboard is stored. The title is an editable field, empty, with the placeholder "Untitled dashboard"; an empty title stores "Untitled dashboard" with the first request. No separate rename issue exists on the board; the stored dashboard keeps Rename in the ⋯ menu and on the card, as today.
- **Kept in the tab.** A typed but unsent message and a typed title are kept in this tab's memory, put into the next draft, and cleared on the first send or on reload. Nothing of it is written to browser storage, the URL or the server.
- **Source of a draft.** The "last used source" default goes away. A source is chosen only when unambiguous: the draft was opened from a source's "Create dashboard" (that source), or the caller has exactly one source. Otherwise none is chosen: the message box is disabled, the source picker is the primary element, the last used source is listed first but not chosen. With no source at all the picker offers "Add source" (the Connect dialog or Upload CSV); a source added there is stored in Sources at once, even if the draft is abandoned, and is chosen in the draft. The chosen source is always visible as a chip in the chat. No message can be sent without a source, which matches `POST /api/v1/dashboards` requiring `sourceId`.
- **No "Draft" or "unsaved" badge.** The chat's empty state says that the dashboard is saved with the first request. The Designer gave the meaning, not the words: the exact copy is hers, in #523, and this change does not invent it. The same holds for the send button's tooltip while no source is chosen.
- **Look.** The three source states (no source, sources but none chosen, one chosen), the chip and the picker are drawn by the Designer in #523. This change states behaviour only.
- **New dashboard buttons.** They send nothing, so they lose their busy state and spinner. The double-store guard moves to the first request: exactly one `POST` per draft.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: MODIFIED "Dashboard page header" (no ⋯ and an editable title on a draft), "New dashboard is created once" (opens a draft, one `POST` per draft, no spinner); ADDED "A new dashboard is a draft until its first request".
- `chat-panel`: MODIFIED "New dashboard" (draft, no empty dashboard stored by opening), "Message box" (disabled without a source, the source chip, the no-source reason), "The panel as drawn" (the source chip instead of the "Source: <name>" line), "The empty panel" (saved-with-the-first-request note, the source picker); ADDED "The source of a draft".
- `source-screens`: MODIFIED "Create dashboard from a source" (opens a draft with that source chosen, stores nothing, no remembered choice, no spinner).

## Archive order

Several requirements modified here are taken from open changes, not from `openspec/specs`, because those changes are the current source:

- `chat-panel` "Message box": from `chat-send-disabled` (itself built on `designer-texts-2026-11-19`). Archive after `designer-texts-2026-11-19` and `chat-send-disabled`.
- `chat-panel` "The panel as drawn" and "The empty panel", and `source-screens` "Create dashboard from a source": from `app-shell` (which adds them). Archive after `app-shell`.
- `app-navigation` "Dashboard page header": from `alerts-ui-corrections` (built on `app-shell`'s text). Archive after `alerts-ui-corrections`.
- `chat-panel` "New dashboard" and `app-navigation` "New dashboard is created once": from `openspec/specs`; no open change touches them.

So: archive after `app-shell`, `alerts-ui-corrections`, `designer-texts-2026-11-19` and `chat-send-disabled`.

## Impact

- Frontend only: `packages/frontend/src/screens/Dashboard.tsx` (the `#/dashboards/new` create effect goes, the draft and its first-request store come in), `chat/model.ts` and `chat/panel.tsx` (no default from `paneloom.chat.source`, the picker order, the disabled box, the chip, Add source), `new-dashboard.tsx` (no busy state, no write of the remembered source), `screens/dashboard-header.tsx` (no ⋯ and the title field on a draft), the Sources card's Create dashboard.
- No API change and no migration: `POST /api/v1/dashboards` already takes `{ sourceId, dashboard }` (both required) and stores the document's `title`; the chat already posts to `POST /api/v1/dashboards/:id/chat`. Add source in the draft uses the existing source routes and forms.
- Design: #523 (empty canvas and chat empty state, the three source states, the chip, the copy).

## Open questions

- An editor who is not an admin cannot add a source (`roles`, "The app follows the role"; the Sources page's Add source is admin-only). The Designer's "No sources at all: the picker shows Add source" is specified for an admin; an editor with no source sees no Add source and the existing line "Ask an admin to connect a database or upload a CSV file." Designer to confirm.
- The Designer wrote "modal: Postgres or CSV upload". The Connect dialog also offers MySQL or MariaDB through its Type control (`source-screens`); this change reuses the dialog as it is.
- The meta row of the header (source name, widget count, update time) on a draft is not decided; until #523 draws it, the implementation keeps the row as for an empty dashboard without the update time.
- The words of the empty-state note and of the no-source tooltip come from #523.
