## Why

Asking the chat "what data this source has?" gets a good answer that ends there: the person still has to think up a request. And the dashboard header names the source but does not lead to its columns. The designer's issue #913 (https://github.com/sotream/paneloom/issues/913) adds ideas under that answer and makes the source's name a link.

## What Changes

- **Ideas under an answer about the data:** up to three `ChatOptions` buttons (the source's suggestions, minus what the dashboard already shows); a click sends the idea. Only under the latest answer, only for a person who can edit, gone once a message is sent. None left, no buttons.
- **The header:** the source's name in the meta row is a link to its View data page, underlined on hover and focus; plain text for a person who cannot open that page.
- **No API change, no prompt change, no model call:** the ideas are the existing `GET /sources/{id}/suggestions` (built in code); "an answer about the data" is recognised by a closed list of phrases in the frontend.

## Capabilities

### Modified Capabilities

- `chat-panel`: "Ideas under an answer about the data" (ADDED).
- `app-navigation`: "Dashboard page header" (MODIFIED, all scenarios kept; two scenarios added).

## Impact

`packages/frontend` (`chat/panel.tsx`, `chat/model.ts`, the dashboard header meta row, a test), docs, `CHANGELOG.md`. `packages/model` and prompts unchanged, so no eval run. No migration, no write path to a source.
