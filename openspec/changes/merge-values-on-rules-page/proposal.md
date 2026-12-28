## Why

After `rename-refuses-existing-value` (#1257) a rename no longer merges, and the Value rules page offers no way to merge on purpose ([#1265](https://github.com/sotream/paneloom/issues/1265)).

## What Changes

- Each rule on the Value rules page gets "Merge with…" in its ⋯ menu: a two-step dialog, pick one or several values of the column, then confirm (counts, name, in how many dashboards the numbers change).
- A merged row lists what was merged.
- The result is one rule with all spellings.
- "Undo merge" brings back the rules as they were.
- The refused-name line leads there.
- A merge by hand in the chat that names a merged value takes all its spellings.

## Capabilities

### New Capabilities

### Modified Capabilities

- `value-rules`: merge options, merge and unmerge routes.
- `source-screens`: the action, the card, Undo, the refusal text.
- `value-merge-chat`: a merge by hand takes a whole rule.

## Impact

Depends on `rename-refuses-existing-value` (archive it first) and on `merged-spelling-fixes` (table and ⋯ menu). Database migration (`value_rules.previous`). API: three new routes. No model prompt change, no billed run. Code: `packages/backend/migrations/`, `packages/backend/src/api/{value-rules,findings,grants,openapi}.ts`, `packages/backend/src/auth/roles.ts`, `packages/frontend/src/{api.ts,types.ts,screens/value-rules-list.tsx}`, `docs/api.md`.
