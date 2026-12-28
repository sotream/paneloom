## Why

Designer issue [#1271](https://github.com/sotream/paneloom/issues/1271), points 1 and 2: on a 3440 px window the inspector shrinks widgets although there is free room beside the canvas, and at 1440 px two charts break into two rows although two equal charts fit.

## What Changes

- The dashboard page is at most 1920 px (was 1400) and starts at the left, next to the chat.
- The canvas gives up only the width the inspector covers.
- A row that cannot keep its proportions is drawn at equal widths; only then does it break.

No model prompt change, no database migration, no API change. The saved layout does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `canvas`: page width, room for the inspector, drawn line sizes.
- `chat-panel`: "Inspector overlay".
- `layout-rules`: `rowLines` tries equal widths before breaking.
- `widget-inspector`: "Grid by canvas width".

## Impact

- `packages/catalog/src/rows.ts` (`rowLines`), its tests
- `packages/frontend/src/ui/ui.css`, `canvas/canvas.css`, `chat/model.ts`
- `packages/storybook/layout/run.ts`, `docs/ui.md`
