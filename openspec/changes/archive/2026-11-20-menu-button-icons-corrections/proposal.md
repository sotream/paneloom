# menu-button-icons-corrections

## Why

While coding `menu-button-icons` (#362, PR #501) the designer revised one decision and added two requirements. `menu-button-icons` is merged, so the revision lives here as its own delta.

## What Changes

- `controls`: `Menu trigger="button"` draws a `ChevronDownIcon` after its label (revises `menu-button-icons` design decision 4, "No change to `Menu`").
- `controls`: the open menu is placed from the trigger button's box, not from the `Menu` root.

## Impact

`packages/design-system/src/Menu.tsx`, `menu.css`, the Menu stories and tests, all in PR #501. Archive after `menu-button-icons` and `alerts-review-448` (which moved the open menu to the top layer).
