## Why

The designer's review of #448 (item 18) and the icon tail of #362 ask the same thing: a quiet ghost button with no frame and no icon is easy to miss and looks different from the ghost buttons that already have one (Show query, Copy SQL, Undo, Run now, Send test). The designer decided it on 20 Nov 2026 and wrote the rule into the description of `Button`: a ghost button always has an icon on the left. `alerts-review-448` listed item 18 as out of scope ("go with #362"); the #362 code is merged (#501, `menu-button-icons`).

## What Changes

- **Design system:** `Button` with `variant="ghost"` requires a leading `icon` (type-level). New exports `PlugZapIcon` and `RotateCcwIcon`; a new `rotate-ccw` gesture in `styles/icon-motion.css` (one counter-clockwise turn, the reverse of the retry's). `DataNote`'s action, `FilterBar`'s Reset and `FilterMultiSelect`'s Clear get their icons.
- **Frontend:** the ghost buttons without an icon get one: Test connection `plug-zap`, Show all / Show fewer `chevron-down`, Change `pencil`, the export's Cancel `x`. Run now (`play`), Send test (`send`) and Undo (`undo-2`) already have theirs.
- **Open for the owner and the designer:** see `design.md`, "Open: not in the designer's list".

## Capabilities

### Modified Capabilities

- `controls`: the `Button` requirement (a ghost Button always has an icon); new `PlugZapIcon` and `RotateCcwIcon`, and the `rotate-ccw` gesture.
- `data-note`: the action has `chevron-down`.
- `filter-controls`: `FilterPopover` Clear `x`, `FilterBar` Reset `rotate-ccw`.
- `dialog-notice`: the footer's Test connection has `plug-zap`.
- `widget-inspector`: History "Show all" `chevron-down`; the Query tab's Change `pencil` and export Cancel `x`.

## Impact

`packages/design-system` (`Button.tsx`, `icons.tsx`, `index.ts`, `DataNote.tsx`, `FilterBar.tsx`, `FilterMultiSelect.tsx`, `styles/icon-motion.css`, tests), `packages/storybook` (Button, Dialog, Filter, Motion stories), `packages/frontend` (`screens/Sources.tsx`, `canvas/history.tsx`, `canvas/query-tab.tsx`, tests), `docs/design-system.md`, `CHANGELOG.md`. No API change. `source-screens` is not modified: its "Test connection (the ghost button)" stays true, and the icon is in the `dialog-notice` footer rule.
