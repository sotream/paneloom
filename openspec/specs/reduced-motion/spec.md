# reduced-motion Specification

## Purpose
TBD - created by archiving change motion-tokens. Update Purpose after archive.

## Requirements

### Requirement: Reduced motion

Under `prefers-reduced-motion: reduce` the design system SHALL NOT animate or transition `transform`, `width`, `clip-path` or `top`. Opacity MAY still change gradually, over `--motion-duration-fast`.

#### Scenario: A fade stays

- **WHEN** the user prefers reduced motion and a widget appears
- **THEN** it fades in over `--motion-duration-fast` and does not move or resize

#### Scenario: Movement is removed

- **WHEN** the user prefers reduced motion and an inspector or dialog opens
- **THEN** nothing slides or scales; the element is in place and only its opacity changes

### Requirement: Skeleton under reduced motion

Under `prefers-reduced-motion: reduce` the skeleton SHALL NOT shimmer. It is a static block.

#### Scenario: A loading widget

- **WHEN** the user prefers reduced motion and a widget is loading
- **THEN** its skeleton has no animation

### Requirement: Progress bar under reduced motion

Under `prefers-reduced-motion: reduce` the indeterminate progress bar SHALL stay at full width and not move, and its opacity SHALL pulse over 2 seconds. The previous static 30% and 93% placements SHALL NOT be used.

#### Scenario: A refreshing widget

- **WHEN** the user prefers reduced motion and a widget is refreshing
- **THEN** the bar spans the full width of the widget, has no translation, and fades in and out with a 2 s cycle

#### Scenario: Normal motion

- **WHEN** the user has no preference
- **THEN** the bar moves across as before

### Requirement: Pressed state under reduced motion

Under `prefers-reduced-motion: reduce` a pressed `Button` or `IconButton` SHALL NOT scale: nothing happens.

#### Scenario: A press with reduced motion

- **WHEN** the user prefers reduced motion and presses a `Button`
- **THEN** it has no transform and no transition of `transform`
