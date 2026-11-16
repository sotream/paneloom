## ADDED Requirements

### Requirement: Pressed state under reduced motion

Under `prefers-reduced-motion: reduce` a pressed `Button` or `IconButton` SHALL NOT scale: nothing happens.

#### Scenario: A press with reduced motion

- **WHEN** the user prefers reduced motion and presses a `Button`
- **THEN** it has no transform and no transition of `transform`
