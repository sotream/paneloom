## ADDED Requirements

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
