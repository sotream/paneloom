## Why

The designer answered the two open questions of the chat redesign on issue #803 (4 Dec). A removal proposal lists widgets that still exist only until the removal is applied, so a type read from the dashboard would vanish exactly when the rows turn to "removed". The type must be stored, as it is for changes. She also decided that the repair line shows on changes only, because only a change saves a version whose widgets went through the catalog check.

## What Changes

- Each widget of a removal proposal in the assistant message's `detail.widgets` gains `type`: the catalog component name of the widget as it is on the dashboard when the answer is stored. `GET` and `POST` return it. It stays after the removal is applied.
- For a proposal stored before this change, the panel takes the type from the current dashboard when the widget is there, otherwise leaves the 16 px icon slot empty.
- `repaired` stays stored on every outcome (audit trail). The panel draws the repair line for an answer with changes only. Nothing is drawn yet; this is the rule the chat redesign follows.
- Out of scope: the removal proposal UI, which is redesigned separately (chat work, session 4).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: one added requirement ("A removal proposal carries its widget types") and one modified requirement ("The panel reads the widget type and the repair"). All its scenarios are kept.

## Impact

- `packages/backend`: `src/api/chat.ts` (`detailBase` for `propose_remove` adds `type` from the dashboard document), tests.
- `packages/frontend`: `src/types.ts` (`detail.widgets[].type?`), `src/chat/model.ts` (the removal rows take `type` as the change rows do), tests.
- `packages/model`: none; `propose_remove` keeps `widgetIds`.
- `docs/api.md`, `CHANGELOG.md`.
- No prompt text change, no billed run, no migration (`detail` is JSON). Read-only toward user data sources.
