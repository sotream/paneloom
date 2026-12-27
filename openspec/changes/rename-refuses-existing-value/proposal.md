## Why

Renaming a value rule to a value the column already has merges two different values with no warning, version or Undo, and changes numbers on every dashboard of the source ([#1257](https://github.com/sotream/paneloom/issues/1257)).

## What Changes

- The server refuses a name the column already has (another rule, or a raw value outside this rule), ignoring case and spaces: `409` `name_taken`.
- The same check runs for `Edit name` on a finding card in the chat.
- A confirmed merge whose name a rule already has adds the values to that rule instead of making a second one.
- Rules that already share a name stay, and the Value rules list marks them.

## Capabilities

### New Capabilities

### Modified Capabilities

- `value-rules`: name check of the rename route.
- `value-merge-chat`: name check of `Edit name`; a merge joins the rule of the same name.
- `source-screens`: the refusal in the name field; the mark of rules that share a name.

## Impact

API: new error `409 name_taken` on `PATCH .../value-rules/:ruleId` and `POST .../chat/finding`. No migration, no model prompt change, no billed run. Code: `packages/backend/src/api/{value-rules,findings,openapi}.ts`, `packages/frontend/src/screens/value-rules-list.tsx`, `packages/frontend/src/chat/panel.tsx`, `docs/api.md`.
