## Why

Issue #1108. Both start-screen cards are buttons, and the #543 rule is that every icon inside a control reacts. The gesture selector covers only `IconButton`, `Button` and `MenuItem`, so the glyph of an `IdeaCard` and the icon of a `SourceChoiceCard` stay dead. `HashIcon` and `ChartBarIcon` are `status` icons with no gesture.

## What Changes

- The glyph of an `IdeaCard` and the icon of a `SourceChoiceCard` play their gesture once on hover or keyboard focus (not on appear, not on touch, still under reduced motion).
- `chart-line`, `table-2`, `file-text`, `database` use the gestures they have.
- New gestures: `hash` (upright strokes, then crossbars) and `chart-bar` (bars draw out from the axis).
- The catalogue moves `HashIcon` and `ChartBarIcon` from `status` to `action`.
- The Motion / Icon gestures story shows both on the cards.
- `ChatChangeRow` type icons stay still.

## Capabilities

### Modified Capabilities

- `dashboard-start-screen`: "The IdeaCard component" (icon kinds); new "The start cards play their icon gesture".
- `icon-catalogue`: new "HashIcon and ChartBarIcon are action icons".
- `controls`: new "Gestures of hash and chart-bar", "Cards are controls for icon gestures".

## Impact

`packages/design-system/src/styles/icon-motion.css`, `icons.tsx`, `icon-catalogue.ts`, the Storybook `Motion` story, and the tests in `tasks.md`.
