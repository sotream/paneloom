## Why

The project principle is that manual editing is always at hand. The designer is planning a side panel with the tabs Query and Edit, where a person can set some fields of a widget by hand (first the change polarity of a KPI, then the title and the sort order) next to "Edit with AI". A hand-made change is only worth something if the next AI edit does not undo it. Today it does: the model gets one widget and replaces it whole, so a field set by hand survives only if the model happens to copy it.

## What Changes

- A widget gets an optional field `pinned`: a list of the paths a person set by hand. Only people set it; the model neither sets nor changes it.
- When the model edits a widget, the code puts every pinned field back to the value it had before the edit, before the answer is validated. The model can see the pinned fields but cannot change them. The edit result says which pinned fields the answer tried to change (`restored`), so the app can say "title is pinned, unpin to let AI change it".
- A person unpins a field by removing it from the list. A hand edit and an unpin are an ordinary dashboard save (`PUT` with `baseVersion`), so they are versions, and revert brings the pins back with the content.
- Generating a new dashboard makes a new dashboard: nothing is pinned in it.

## Capabilities

### New Capabilities

- `widget-pinning`: the `pinned` field, who may set it, and how an AI edit keeps it.

### Modified Capabilities

None.

## Impact

- `packages/catalog` (widget schema, generated JSON schema, fixtures), `packages/model` (`editWidget` and `generateDashboard` post-processing, the edit result), `packages/backend` (the edit route returns `restored`; OpenAPI), `docs/catalog.md`, `docs/model.md`, `docs/api.md`, `CHANGELOG.md`.
- The prompt text does not change. Telling the model about pinned fields is a later change: a prompt change needs the measured eval in `docs/model.md`. The guarantee comes from the code, so it holds with any prompt and any model.

## Out of scope

- The side panel, its controls and the way a pinned field is shown (the designer's design, then a frontend change).
- Which fields the panel offers (polarity, title, sort, threshold, column visibility, component type): this change makes any field of `props` and the sort order pinnable; each control is its own change.
- Pinning `query` fields other than `orderBy`, and pinning `layout`.
