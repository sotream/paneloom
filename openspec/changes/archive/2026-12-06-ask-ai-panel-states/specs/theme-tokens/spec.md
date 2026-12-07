## ADDED Requirements

### Requirement: surface-action-soft is interim

The colour collection SHALL define `color-surface-action-soft` (light `#E6DACF`, dark `#34353A`) and `color-surface-action-soft-hover` (light `#D9CBBE`, dark `#3F4045`), the plate of the Ask AI send and Stop button and its hover and focus fill. The designer owns the values.

#### Scenario: The values

- **WHEN** the tokens are read in the light and in the dark theme
- **THEN** they have the four values above

### Requirement: surface-action-soft lives in the interim file

Until the export has the two tokens, `packages/design-system/src/styles/pending-tokens.css` SHALL define them with the interim comment: the light values in `:root`, the dark values in both dark blocks the token build uses (`:root[data-theme="dark"]` and `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`). The export files SHALL NOT be edited. The drift tests SHALL accept the tokens while the file defines them, and `docs/design-system.md` SHALL name the file.

#### Scenario: The interim definitions

- **WHEN** `pending-tokens.css` is read
- **THEN** it defines both tokens in `:root` and in both dark blocks, with the interim comment

### Requirement: A test notices the export

A test SHALL fail, naming `pending-tokens.css` and the declarations to delete, when the designer's export defines `surface-action-soft` or `surface-action-soft-hover`.

#### Scenario: The export arrives

- **WHEN** the export defines `surface-action-soft`
- **THEN** the guard test fails and names the file and the declarations to delete
