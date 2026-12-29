## Why

Issue #1267. The dashboard card's meta line is cut at its end, so a long source name hides the update time the list is sorted by. The thumbnail of a large dashboard squeezes every row into the frame, so its cells become empty strips.

## What Changes

- The card gets a frame like `SourceCard`; border, shadow and focus ring move from the thumbnail to the card. Tilt and rim stay on the thumbnail.
- The text is always two lines: name (lock if restricted) and time; source (cut in the middle) and widget count or the warning. A search match adds a third line. The word "Updated" leaves the card's visible text.
- The "⋯" menu moves to the top right corner of the thumbnail.
- A thumbnail of more than 12 rows is drawn at the 12-row scale from the top and cut by the frame.
- **BREAKING** (design-system package): the `dashboardMeta` export is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-navigation`: the Dashboards page card, "Layout thumbnail", "One hover language for cards", "Relative time" (the card's words and tooltip), "A dashboard card marks widgets that need editing".
- `dashboards-toolbar`: "The match line" comes under the card's second line.

## Impact

- `packages/design-system`: `DashboardCard.tsx`, `styles/cards.css`, `layout-thumbnail.ts`, `index.ts`, tests.
- `packages/frontend`: `screens/Dashboards.tsx`, tests. `packages/storybook`: stories, `layout/components.ts`.
- `docs/ui.md`, `docs/design-system.md`.
- No prompt change, no database migration, no API change.
