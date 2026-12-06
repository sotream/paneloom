## ADDED Requirements

### Requirement: SquareIcon

`icons.tsx` SHALL export `SquareIcon`, drawn from Lucide `square`, an `action` icon with the gesture class `pl-gesture--square`: on hover and keyboard focus of its control it shrinks to 0.8 and returns. `icon-motion.css` SHALL have its hover rule and its reduced-motion rule, and `ICON_CATALOGUE` an entry for it. The Stop button draws it at 8 by 8 px with a 1.5 px radius in `icon-default`.

#### Scenario: The square

- **WHEN** a `SquareIcon` is inside a hovered `IconButton`
- **THEN** it shrinks to 0.8 and returns once, and under reduced motion it does not move

#### Scenario: The catalogue test

- **WHEN** the catalogue test runs
- **THEN** it passes with `SquareIcon` exported, catalogued, with its gesture class and its rules

### Requirement: Retry and error icons are not redrawn

The Retry of a stopped or failed Ask AI turn SHALL use the existing `RotateCcwIcon` (`rotate-ccw`) and its error line the existing `CircleAlertIcon` (`circle-alert`).

#### Scenario: Existing icons

- **WHEN** a stopped turn and a failed turn are drawn
- **THEN** they use `RotateCcwIcon` and `CircleAlertIcon` from `icons.tsx`, and no inline `<svg>`
