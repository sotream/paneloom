## Why

The designer answered open question 8 of `fk-joins` (the wording of the "Make this query cheaper" section). She kept the place and the blocks and replaced the intro paragraph. The requirement "The Query tab suggests SQL for the database, and never runs it" (`widget-inspector`, added by `fk-joins`, not yet archived) carries the old intro. A merged change is not edited, so the new text is here.

## What Changes

- `widget-inspector`, "The Query tab suggests SQL for the database, and never runs it": the intro paragraph reads "Paneloom only reads your data. Someone who can change the database can run this SQL to make the query faster." instead of "Paneloom only reads your data. It never creates anything. These are suggestions for someone who can change the database: read them, then run them yourself." Nothing else changes; the last sentence about the designer's confirmation now says it was given.

## Capabilities

### Modified Capabilities

- `widget-inspector` (added by `fk-joins`, not yet archived): the requirement above. The whole text is given, as the other corrections do.

## Impact

`packages/frontend` (`messages.ts`, `canvas/query-tab.tsx`), implemented with `fk-joins` group 8. No backend, no data, no migration.
