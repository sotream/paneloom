## ADDED Requirements

### Requirement: Motion of a change of mode uses the exported tokens

The export of 6 December defines `motion-duration-transition`, `motion-ease-emphasized`, `motion-duration-reveal`, `motion-ease-reveal` and `motion-stagger`. The design system SHALL NOT redefine them, and the two transitions of `dashboard-start-screen` SHALL use them, with `--motion-duration-base`, `--motion-ease-exit` and `--motion-duration-fast`, and no literal duration or curve.

#### Scenario: The values

- **WHEN** the design system styles are loaded
- **THEN** `--motion-duration-transition` is 800ms, `--motion-ease-emphasized` is `cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-duration-reveal` is 620ms, `--motion-ease-reveal` is `cubic-bezier(0.4, 0, 0.2, 1)` and `--motion-stagger` is 60ms
