## ADDED Requirements

### Requirement: Motion tokens of a change of mode

The design system SHALL have four motion tokens: `--motion-duration-transition` 800 ms, `--motion-ease-emphasized` `cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-duration-reveal` 620 ms and `--motion-ease-reveal` `cubic-bezier(0.4, 0, 0.2, 1)`. The switch of `dashboard-start-screen` SHALL use them, with `--motion-duration-base`, `--motion-ease-exit` and `--motion-duration-fast`, and no literal value.

#### Scenario: The values

- **WHEN** the design system styles are loaded
- **THEN** `--motion-duration-transition` is 800ms, `--motion-ease-emphasized` is `cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-duration-reveal` is 620ms and `--motion-ease-reveal` is `cubic-bezier(0.4, 0, 0.2, 1)`

### Requirement: The motion tokens are interim

The four tokens SHALL be declared in `packages/design-system/src/styles/pending-tokens.css` until the designer's export has them. The export files are never edited.

#### Scenario: The export arrives

- **WHEN** the designer's export defines one of the four tokens
- **THEN** a test fails and names `pending-tokens.css`, so the interim declarations are deleted
