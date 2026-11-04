## Why

The designer sent samples of the two remaining token files: `typography.json` (root `typography`) and `effect.json` (root `effect`), in DTCG shape with composite values. A typography token is an object (`fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`) with an extension for tabular numbers. A shadow token is an object or an array of objects (`color`, `offsetX`, `offsetY`, `blur`, `spread`) whose colors may be aliases. The converter rejects object values today, so the full export cannot pass. The color sample also carries `com.figma.codeSyntax` with the CSS name Figma shows to developers, which is exactly what the Figma, tokens, code check needs.

## What Changes

- **Typography** tokens become one CSS variable per property: `--typography-data-font-family`, `-font-size`, `-font-weight`, `-line-height`, `-letter-spacing`, and `-font-variant-numeric` when an extension of any namespace carries `fontVariantNumeric`. Font families are quoted only when they need to be.
- **Shadow** tokens become one variable holding a `box-shadow` value: `--effect-shadow-popover: 0px 8px 24px 0px #0000000F`. An array becomes comma-separated layers, in order. Aliases inside a layer (the color) become `var()` references.
- **Aliases inside composites** are allowed in any field and must point at a plain token (a color or a dimension), never at a typography or shadow token. A shadow token may alias another shadow token as a whole.
- **Code syntax check.** When a token carries `$extensions["com.figma.codeSyntax"].WEB`, it must equal `var(--<css name>)`. A difference fails the build and names the token, the Figma value and the CSS name. This is the check that the name in Figma and the name in code are the same.
- **Collisions.** Two tokens that produce the same CSS variable name are an error naming both.
- Dimension and text values stay strings with units (`"12px"`), line height a number, as the designer sends them. The stable-DTCG `{ value, unit }` objects are not accepted; the designer's strings are the contract.
- `docs/catalog.md` documents the mapping and drops the "not supported yet" note.

## Capabilities

### New Capabilities

- `composite-tokens`: the typography and shadow mapping, the alias rules, the code syntax check and the collision check.

### Modified Capabilities

None. Simple tokens, the theme blocks and the file grouping are unchanged.

## Impact

- `packages/catalog/src/tokens.ts` (and a small helper module), tests in `packages/catalog/test/`, `docs/catalog.md`, `CHANGELOG.md`.
- Output for the committed tokens is unchanged byte for byte.

## Out of scope

- Committing any file or value from the designer's Figma file. Tests use neutral sample values of the same shape. Her extension namespace is not written into the code or the tests: `fontVariantNumeric` is read from any namespace, so her studio's name stays out of the repository until she approves the credit text.
- The Tailwind theme, the Button and every design-system component (group 5), and font files (self-hosting a font and its licence is a separate decision).
- Mapping a text style to the CSS `font` shorthand: it cannot carry letter spacing or numeric variants, so the properties stay separate.
- A dark variant of typography or effects: none was announced. They would work through the existing dark files, since the comparison is per CSS variable.
