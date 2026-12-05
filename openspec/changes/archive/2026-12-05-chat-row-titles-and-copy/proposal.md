## Why

The designer reported two things. A Filter added or removed through the chat shows its widget id ("filter_channel") in the change and removal rows, because `titleOf` in `packages/model/src/chat.ts` and the titles map in `packages/backend/src/api/chat.ts` read `props.title` only, and a Filter's name is `label` (#819). And two copy decisions: the Alerts empty state names the alertable widgets first, and the Webhooks tab repeats its own name in a visible heading (#822).

## What Changes

- A row title is `title`, else (Filter) `label`, else the component type name, never the id. This covers `ChatChange.title`, the removal proposal's `detail.widgets[].title` and the panel's restored lines (`chat/panel.tsx`, which also falls back to the id).
- Rows already stored are not migrated. The panel shows no id as a title: a stored title equal to its widget id is replaced by the live widget's title/label, else the type name from the stored `type`, else shown as stored.
- The type names are those of the canvas `titleOf`: KPI, Line chart, Bar chart, Data table, Filter.
- Alerts empty state body: "Alerts work on KPI cards and line charts. Open a dashboard, select one, and add an alert in its Alerts tab." Heading and button unchanged. Both specs that quote the text are modified, as are `docs/design-system.md` and `packages/design-system/src/EmptyState.tsx` at implementation.
- Settings, Webhooks: the heading "Webhooks" is visually hidden (`pl-sr`), stays in the DOM with `tabIndex={-1}` as the focus target and region name; the description line stays visible.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: one added requirement ("A row title names the widget").
- `alerts-screens`: "The Alerts page" (the text in "Reports but no alerts"); all scenarios kept.
- `alert-components`: "EmptyState for alerts" (the body); all scenarios kept.
- `settings-screen`: "The Webhooks tab" (the heading); all scenarios kept, one added.

## Impact

- `packages/model/src/chat.ts`, `packages/backend/src/api/chat.ts`, `packages/frontend/src/chat/panel.tsx`, `packages/design-system/src/EmptyState.tsx`, `packages/frontend/src/screens/Webhooks.tsx`, `docs/design-system.md`, tests, `CHANGELOG.md`.
- No prompt text change and no billed run: titles reach only the stored `detail` and the UI; the model's history is `role` and `text`.
- Read-only toward user data sources.
