## ADDED Requirements

### Requirement: layout-page-inset is interim until the export has it

The token `layout-page-inset` (designer's decision, #855) SHALL be the space from the window edge to the page's text line: 40 px from 1024 px, 24 px (`space-6`) from 640 to 1023 px, 16 px (`space-4`) below 640 px. Until the export has it, `pending-tokens.css` SHALL define it with the interim comment; the export SHALL NOT be edited. A test SHALL fail, naming the file, when the export defines it.

#### Scenario: The interim definitions

- **WHEN** `pending-tokens.css` is read
- **THEN** it defines `--layout-page-inset: var(--space-4)` in `:root`, `var(--space-6)` in `@media (min-width: 640px)` and `40px` in `@media (min-width: 1024px)`, with the comment that it is interim and the designer owns the value

#### Scenario: The values

- **WHEN** the computed `--layout-page-inset` is read at 1440, 1024, 1023, 640 and 639 px
- **THEN** it is 40, 40, 24, 24 and 16 px

#### Scenario: The export arrives

- **WHEN** `dimension.json` defines `layout-page-inset`
- **THEN** a test fails, naming `pending-tokens.css` and the declarations to delete

#### Scenario: One definition

- **WHEN** the stylesheets are read
- **THEN** `.pl-appnav`, `.screen--page` and `.screen--tabbed` take their side space from `var(--layout-page-inset)`, and no other file declares it
