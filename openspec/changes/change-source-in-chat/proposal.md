## Why

Issue #930. On the start screen a person picks an idea, changes the source and sends: the idea of the old source is still in the field, so the AI answers that there is no such data. After that answer the source cannot be changed (the decision of #523, "the source changes only on the start screen"), so the person has to copy the request and start a new dashboard.

## What Changes

- Start screen: changing the source clears the field only when it holds an idea the person has not edited; anything typed or edited stays.
- Chat: under the latest answer (after its options) the line "Source: <name>" and the ghost button "Change source", which opens the source list of the start screen. Shown while the dashboard has never had a widget, the latest answer is a question or a text, the person can send messages, and there is another source or the person can add one.
- After another source is chosen the person stays in the chat: the options of the last answer go; the last request returns into the field and is not sent (unless it is an unedited idea or a picked option, or the field has text); the line, the meta line and the canvas ideas show the new source.
- The change leaves no trace in the chat and adds no version.
- Server: new `POST /api/v1/dashboards/{id}/source` that moves the dashboard without a version and keeps the chat, with a cut (`dashboards.chat_from_seq`) so the model sees only the messages sent after the change. No prompt text changes.
- A restricted old source: the chat is cleared as today and the start screen opens, with the request in the field.
- **Replaces** "the source changes only on the start screen" (#523; decision 4 of the archived `dashboard-start-screen`; the panel-layout sentence of "New dashboard" in `chat-panel`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: "New dashboard" and "The source picker in Ask AI" modified; "A source change in the chat" and "The model sees only the messages after a source change" added.
- `dashboard-start-screen`: "The source trigger in the field" modified (the clearing rule).
- `dashboards-api`: "A source change keeps the conversation" added; the `PUT` move is unchanged.

## Impact

`packages/backend` (new route and its row in the permission and access tables, migration `0025_chat_cut.sql`, the history read in `api/chat.ts`, openapi), `packages/frontend` (panel, Dashboard, source picker, new-dashboard field, messages), `docs/api.md`, `docs/ui.md`, `CHANGELOG.md`. No model prompt text changes and no billed run.
