# theme-tokens Specification

## Purpose
TBD - created by archiving change add-theme-tokens-and-widget-states. Update Purpose after archive.

## Requirements

### Requirement: A dark theme from a second token file

`tokensToCss` SHALL accept an optional second token tree for the dark theme. The first tree stays the base and the light theme. The output SHALL contain the base in `:root`, and, when the dark tree has at least one value that differs from the base, the differing tokens in `:root[data-theme="dark"]` and in `@media (prefers-color-scheme: dark)` under `:root:not([data-theme="light"])`. Without a dark tree, or when no value differs, the output SHALL be identical to the output for the base alone.

#### Scenario: Only differences are written

- **WHEN** the dark tree repeats a token with the base value and changes another
- **THEN** only the changed token appears in the dark blocks

#### Scenario: A user choice wins

- **WHEN** the output is read
- **THEN** the media query block excludes `[data-theme="light"]` and the attribute blocks cover `dark`

#### Scenario: No dark file, no change

- **WHEN** the committed `tokens/tokens.json` is converted with no dark tree
- **THEN** the output equals the output of the previous version byte for byte

### Requirement: A dark token must exist in the base

A dark token whose path is not in the base SHALL be an error naming the path. Name segments and values in the dark tree SHALL follow the same rules as the base, and an alias SHALL point to a token that exists in the base.

#### Scenario: Invented token

- **WHEN** the dark tree has `color.accent.x` and the base does not
- **THEN** `TokenError` names `color.accent.x`

#### Scenario: Bad alias in dark

- **WHEN** a dark value is an alias to an unknown token
- **THEN** `TokenError` names the token and the target

### Requirement: The command reads the dark file

The token command SHALL read `tokens.dark.json` beside the input file when it exists, or a path given as a third argument, and SHALL leave no output file when any input is invalid.

#### Scenario: Invalid dark file

- **WHEN** the dark file contains an invented token
- **THEN** the command exits non-zero, names the token and writes no output

### Requirement: A drawn token that is not exported yet is interim

When the designer's components use a token that the committed export does not yet have, the design system MAY define it in one file, `packages/design-system/src/styles/pending-tokens.css`, with exactly the drawn values and a comment that it is interim and that the designer owns the value. This SHALL apply to `page-title` (24/32 px, weight 500, letter spacing -1%) and `heading` (16/24 px, weight 500) only until the export defines them. A test SHALL fail when `packages/catalog/tokens/export/typography.json` defines `page-title` or `heading`, naming the file to delete. The export itself SHALL NOT be edited by hand.

#### Scenario: Interim values

- **WHEN** `pending-tokens.css` is read
- **THEN** it defines `--typography-page-title-*` and `--typography-heading-*` with the values above and the comment

#### Scenario: The export arrives

- **WHEN** a new export defines `heading`
- **THEN** the test fails and names `pending-tokens.css`, and deleting the block makes it pass

#### Scenario: The export is untouched

- **WHEN** this change's files are compared with `packages/catalog/tokens/export`
- **THEN** no file of the export differs
