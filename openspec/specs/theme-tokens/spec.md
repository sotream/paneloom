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

### Requirement: Light neutrals are warm

The light color and data collections SHALL be the designer's warm-neutral export. Every changed light token SHALL keep its relative luminance within 0.003 of the previous value, `text-subtle` SHALL have a contrast of at least 4.5:1, and `border-control` and `series-other` of at least 3:1, on `surface-canvas`, `surface-default` and `surface-sunken`, and the dark files SHALL be unchanged.

#### Scenario: Dark is untouched

- **WHEN** the change is applied
- **THEN** `color.dark.json`, `data.dark.json` and every non-light token file are byte-identical to `main`

#### Scenario: Contrast holds

- **WHEN** the contrast of `text-subtle`, `border-control` and `series-other` is computed on the three light surfaces
- **THEN** the minimums are at least 4.78:1, 3.03:1 and 3.18:1, and a test asserts the 4.5:1 and 3:1 floors

#### Scenario: Complete data set

- **WHEN** the light and dark `data` token paths are compared
- **THEN** every dark path exists in light, including `series-other`, and the token build succeeds

### Requirement: accent-illustration is illustration-only

`color.accent-illustration` SHALL exist in the light theme and generate `--color-accent-illustration`. `color.dark.json` SHALL give it the dark value `#FF6A3D` (the value of `accent-fill`, the placeholder Figma has) until the designer sends dark values for the illustrations. It SHALL be referenced only by the illustration files of `illustrations` and the module that draws them, never by a component's style, a control, a story's own markup or a screen, and its documentation SHALL say it is for illustrations only because it does not reach 3:1 on the light surfaces.

#### Scenario: Unused

- **WHEN** the source tree is searched for `accent-illustration` outside the token files, generated CSS, tests, docs, `packages/design-system/src/illustrations/` and the module that draws them
- **THEN** there is no match

#### Scenario: A dark placeholder

- **WHEN** the tokens are converted with `color.dark.json`
- **THEN** `--color-accent-illustration` is `#FF6A3D` in the dark blocks

### Requirement: Old light literals are reported, not rewritten blindly

A repository search for the old light hex values and `rgba(103,100,92,…)` SHALL be run, and a hit SHALL be replaced by its variable only if it maps to exactly one token and is clearly that token written as a literal. Every other hit SHALL be listed in the pull request description with file and line and left unchanged. Dark-theme values SHALL NOT be changed.

#### Scenario: Ambiguous hit

- **WHEN** `#F8F6F1` or `#17181A` appears and could be more than one token
- **THEN** it is listed in the PR description and not replaced
