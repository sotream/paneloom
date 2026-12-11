## Why

The designer's issue #1023: the SQL block in Query details has no border, its side gradient looks accidental, and a long line hides the end of the query (in a test run on 11 Dec the filter that changed a total, `WHERE "amount" >= 0`, was at the end of a long line). The product's claim is that every number can be traced to its query, so the query has to be readable on first look.

## What Changes

- The SQL block gets a 1 px `border-default` frame; the side gradient (edge shadow) is removed.
- A long line soft-wraps at spaces; an identifier is still never split, so only a single unbreakable token scrolls sideways.
- Scrollbars are thin and shown only when needed. The Copy button stays.
- Replaces the earlier decision "a long line scrolls sideways with an edge shadow".

## Impact

- `packages/frontend/src/canvas/canvas.css` (`.query-tab__sql`), `docs/ui.md`, tests.
