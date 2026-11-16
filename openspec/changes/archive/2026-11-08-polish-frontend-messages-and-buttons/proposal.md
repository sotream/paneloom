## Why

Three small defects of the frontend that need no designer:

- the failure text for an unreachable model says "Check that Ollama is running" even when the provider is a hosted one;
- three screens put two `primary` buttons in view at once (Sources and Access: the page and a dialog; the sign-in: the identity-provider link and the token form), against the designer's rule that `primary` marks one main action;
- a widget error shows no code, only a sentence, and the designer asked for a real list of codes the backend gives.

## What Changes

- The "model could not be reached" sentence names no provider: "The model could not be reached. Check that the model server is running and its settings are correct."
- One `primary` button per layer: a dialog is a layer. A page behind an open dialog has none of its own to compete with: its buttons are `secondary`. The sign-in screen has the identity-provider link as `primary` when that mode is on, and then the token form's submit is `secondary`; in token mode alone the submit is `primary`.
- A widget error shows a short code with its sentence. The codes are the ones the backend returns for a widget run: `query_timeout`, `source_unreachable`, `query_rejected`, written `E_QUERY_TIMEOUT`, `E_SOURCE_UNREACHABLE`, `E_QUERY_REJECTED`; any other failure is `E_UNKNOWN` and a rate limit is `E_RATE_LIMITED`. The list is in `docs/ui.md`.

## Capabilities

### Modified Capabilities

- `frontend-components`: messages, one primary button per layer, widget error codes.

## Impact

- `packages/frontend/src/messages.ts`, `src/screens/*`, `src/canvas/index.tsx` (the codes, applied when the widget frame is swapped), tests, `docs/ui.md`, `CHANGELOG.md`.

## Out of scope

- The widget frame swap (`swap-frontend-to-design-system`, task 2.3) except for the code mapping it will use.
