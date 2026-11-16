## Why

Designer round 7, point 5. Today a dashboard is built once on the Build screen (`POST /generate`) and changed one widget at a time through "Edit with AI" in the inspector (`POST .../widgets/{id}/edit`, the "Refine" button). The designer draws one place for both: a chat panel on the left of the dashboard (340 px, with history, as in Claude). The owner decided: New dashboard opens an empty dashboard with the chat, one conversation builds and edits it, a selected widget scopes the conversation, the panel collapses to a 48 px strip, and the inspector, on the right, overlays the canvas when the canvas would otherwise be under 960 px wide. This change depends on `app-navigation` (routes, `#/dashboards/new`).

## What Changes

- **Chat panel** on the left of a dashboard page (and of an empty new dashboard), 340 px, header "Ask AI" with a collapse button, replacing Refine and the Build form. The history shows the person's messages on the right on `surface-sunken`; an AI answer shows steps (a pulsing dot, then a check), a summary of the changes and Undo, and hovering a summary row highlights that widget on the canvas. A clarifying question shows 2-3 option buttons; the chosen answer is posted as a normal message. The model may also say it cannot.
- **Message box** grows to 8 lines (160 px); Enter sends, Shift+Enter adds a line; an arrow send button sits inside the field and the source is shown under it.
- **New dashboard** creates an empty dashboard (no widgets) on a source chosen in the panel's first state, and opens it with the panel focused and suggestions based on the source's columns. The first message builds it, later ones change it: one conversation. An empty dashboard may be saved, is listed and can be deleted.
- **One conversation** per dashboard, kept with the dashboard (server side), so a reload or another person sees it. Each turn that changes the dashboard is a new version, as every change is today.
- **Selected-widget scope**: a selected widget (a click on the widget body, Show query or Edit) appears as a chip above the box ("Sales by category ×") with a way to clear it; a message then changes only that widget (the existing edit rules, pins restored). With nothing selected a message may add, replace or remove widgets.
- **Collapse**: a button collapses the panel to a 48 px strip with an icon (`slow`, `standard`) and an unread dot; the choice is remembered per browser.
- **Inspector** on the right. When the canvas would be under 960 px wide with the panel and the inspector both open, the inspector overlays the canvas with `shadow-popover` (floating, as it does today from 640 to 1023 px) instead of shrinking it; otherwise it moves the canvas aside. The Refine field is removed; the widget's History stays.
- **Motion**: a message appears with a fade plus a 4 px rise (`base`, `enter`); under reduced motion only the opacity change stays, at `fast`.
- Backend: `POST /api/v1/dashboards/{id}/chat` and `GET /api/v1/dashboards/{id}/chat`; a prompt version and eval cases for the turn kinds.

## Capabilities

### New Capabilities

- `chat-panel`: the panel, the conversation, scoping, collapse and the inspector overlay rule.

### Modified Capabilities

None.

## Impact

- `packages/frontend` (panel, canvas layout, removal of Build form and Refine), `packages/backend` (chat routes, a table `dashboard_messages`, migration), `packages/model` (a chat turn: prompt, parser, validator reuse), `packages/evals` (cases for add, replace-selected, clarify, refuse, out-of-scope), `docs/ui.md`, `docs/api.md`, `docs/model.md`, `docs/security.md`, `CHANGELOG.md`.
- A new prompt version: its eval run is billed and stays with the lead (a peer session), under the existing cap (10 USD, Haiku only, stop at 8); the implementer never runs billed evals.

## Out of scope

- Streaming tokens into the panel (a turn answers when done; the widget shell already shows assembling).
- Several conversations per dashboard, sharing a thread, mentions, attachments, voice.
- Removing widgets by chat without confirmation: removal is shown as a proposal the person applies (see design).
- Widget animations other than the message appearance, the collapse and the step dot (change `widget-animations`).
