## Why

Designer round 7, point 5. Today a dashboard is built once on the Build screen (`POST /generate`) and changed one widget at a time through "Edit with AI" in the inspector (`POST .../widgets/{id}/edit`, the "Refine" button). The designer draws one place for both: a chat panel on the side of the dashboard. The owner decided: New dashboard opens an empty dashboard with the chat, one conversation builds and edits it, a selected widget scopes the conversation, the panel collapses to a 48 px strip, and the inspector overlays the canvas when the canvas would otherwise be under 960 px wide. This change depends on `app-navigation` (routes, `#/dashboards/new`).

## What Changes

- **Chat panel** on the right of a dashboard page (and of an empty new dashboard), replacing Refine and the Build form. A message box, the conversation, and the model's answers: it adds or replaces widgets, asks a question, or says it cannot.
- **New dashboard** creates an empty dashboard (no widgets) on a source chosen in the panel's first state, and opens it with the panel focused. The first message builds it.
- **One conversation** per dashboard, kept with the dashboard (server side), so a reload or another person sees it. Each turn that changes the dashboard is a new version, as every change is today.
- **Selected-widget scope**: when a widget is selected the panel shows "Changing: <title>" with a way to clear it; a message then changes only that widget (the existing edit rules, pins restored). With nothing selected a message may add, replace or remove widgets.
- **Collapse**: a button collapses the panel to a 48 px strip with an icon button and an unread dot; the choice is remembered per browser.
- **Inspector overlay**: when the canvas would be under 960 px wide with the panel and the inspector both open, the inspector overlays the canvas (floating, as it does today from 640 to 1023 px) instead of shrinking it.
- Backend: `POST /api/v1/dashboards/{id}/chat` and `GET /api/v1/dashboards/{id}/chat`; a prompt version and eval cases for the turn kinds.

## Capabilities

### New Capabilities

- `chat-panel`: the panel, the conversation, scoping, collapse and the inspector overlay rule.

### Modified Capabilities

None.

## Impact

- `packages/frontend` (panel, canvas layout, removal of Build form and Refine), `packages/backend` (chat routes, a table `dashboard_messages`, migration), `packages/model` (a chat turn: prompt, parser, validator reuse), `packages/evals` (cases for add, replace-selected, clarify, refuse, out-of-scope), `docs/ui.md`, `docs/api.md`, `docs/model.md`, `docs/security.md`, `CHANGELOG.md`.
- A new prompt version: its eval run is billed and needs the owner's OK (cap and model as in `docs/model.md`).

## Out of scope

- Streaming tokens into the panel (a turn answers when done; the widget shell already shows assembling).
- Several conversations per dashboard, sharing a thread, mentions, attachments, voice.
- Removing widgets by chat without confirmation: removal is shown as a proposal the person applies (see design).
- The animations of the panel (change `widget-animations` extends to it later).
