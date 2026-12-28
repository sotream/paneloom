## Why

A spelling finding cannot be merged once any other message follows it (https://github.com/sotream/paneloom/issues/1260): its buttons go, the finding is not made again while the old one is pending, and a written merge request gets the fixed refusal. The chart keeps showing two values that look the same.

## What Changes

- A finding keeps its buttons until every group is decided, wherever it is in the conversation.
- A written merge request ("merge the channel spellings") brings the pending finding back as the latest message; the older copy loses its buttons.
- The fixed "I can’t merge values like that yet" text is used only when nothing is pending.
- Before a merge, the card says how many other dashboards it changes.
- A group merged in another dashboard folds into one line, "Merged in another dashboard.", and cannot be merged a second time.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `value-merge-chat`: asking for a pending finding again, the fixed text, decided groups on stored cards, the other-dashboards line.
- `chat-panel`: which finding cards have buttons.

## Impact

- `packages/backend/src/api/findings.ts`, `chat.ts`, `openapi.ts`
- `packages/frontend/src/chat/findings.ts`, `panel.tsx`, `src/types.ts`
- API: additive fields in the `detail` of a `propose_merge` message; one more case of `409` `finding_decided`.
- No prompt text change (no billed eval run). No database migration (`detail` is jsonb).
