# token-sources Specification

## Purpose
TBD - created by archiving change add-token-export-sources. Update Purpose after archive.

## Requirements

### Requirement: Several files per theme

The token command SHALL accept a directory and SHALL merge all files named `<name>.json` or `<name>.light.json` into the base (light) tree and all files named `<name>.dark.json` into the dark tree, then convert as for a single base and dark tree. Aliases SHALL resolve after the merge, so a token may point at a token of another file. With no argument the command SHALL read `packages/catalog/tokens`, and for the committed files the output SHALL be identical to the previous output.

#### Scenario: The designer's file set

- **WHEN** a directory holds `color.light.json`, `color.dark.json`, `data.light.json`, `data.dark.json` and `dimension.json`, and a `data` token aliases a `color` token
- **THEN** the base block holds the merged light tokens, the dark blocks hold only the dark differences, and the alias is a `var()` reference to the color token

#### Scenario: Unchanged default

- **WHEN** the command runs on the committed `tokens` directory
- **THEN** the output equals the output of the previous version byte for byte

### Requirement: Collisions and unknown files fail the build

Two files that define the same token path in the same theme SHALL be an error that names the path and both files. A `.json` file in the directory that does not match one of the three name patterns SHALL be an error that names the file. A failed run SHALL leave no output file. Non-JSON files SHALL be ignored.

#### Scenario: Duplicate token

- **WHEN** `color.light.json` and `extra.json` both define `color.surface-canvas`
- **THEN** the command exits non-zero, names `color.surface-canvas` and both file names, and writes nothing

#### Scenario: Misspelt mode

- **WHEN** the directory holds `color.drak.json`
- **THEN** the command exits non-zero and names `color.drak.json`

#### Scenario: Deterministic order

- **WHEN** the same files are read on two runs
- **THEN** the output is identical, and files are merged in sorted name order

### Requirement: Dashes are the naming rule

The documentation SHALL state that token names use dashes, that an alias reads `{color.surface-canvas}` and that the CSS variable is the dotted path joined with dashes (`--color-surface-canvas`). `docs/spec.md` SHALL record decision D5 as decided by the designer and the component name `DataTable` as agreed.

#### Scenario: Docs match the code

- **WHEN** `docs/catalog.md` is read
- **THEN** it names the file patterns of the previous requirement and the alias form, and a test keeps the patterns in the document equal to those in the code
