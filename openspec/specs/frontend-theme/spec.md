# frontend-theme Specification

## Purpose
TBD - created by archiving change swap-frontend-to-design-system. Update Purpose after archive.

## Requirements

### Requirement: Tokens come from the committed export

The frontend SHALL take every colour, type and spacing variable from the designer's token export stored in `packages/catalog/tokens/export/`, converted at build time by the catalog converter for both themes, and SHALL NOT define colour, type or spacing values of its own. The export SHALL be stored unchanged, with a `README.md` naming the export, its date and the designer. Each variable used by a stylesheet of the frontend or the design system SHALL exist in the generated CSS.

#### Scenario: Fresh clone

- **WHEN** the repository is cloned and the frontend is built with no local folders
- **THEN** the build output contains the generated token variables for the light and the dark theme

#### Scenario: Missing variable

- **WHEN** a stylesheet uses a variable that the export does not define
- **THEN** the drift test fails and names the variable and the file

#### Scenario: Two values for one name

- **WHEN** the same CSS variable name is defined by the export and by `tokens.json` with different values
- **THEN** a test fails

### Requirement: Contrast of text on surfaces

A test SHALL check the text and surface pairs the design system uses, in both themes, against 4.5:1, and SHALL report a failing pair by token names.

#### Scenario: Failing pair

- **WHEN** a token pair is below 4.5:1
- **THEN** the test fails with the two token names and the ratio
