# composite-tokens Specification

## Purpose
TBD - created by archiving change add-composite-tokens. Update Purpose after archive.

## Requirements

### Requirement: Typography tokens

A token of type `typography` whose value is an object SHALL be written as one CSS variable per property: `--<name>-font-family`, `-font-size`, `-font-weight`, `-line-height`, `-letter-spacing` (when given) and `-font-variant-numeric` (when an extension of any namespace carries `fontVariantNumeric`), in that order. `fontFamily`, `fontSize`, `fontWeight` and `lineHeight` SHALL be required and any other key SHALL be an error naming the token. A font family SHALL be unquoted when it is a plain identifier and double-quoted otherwise.

#### Scenario: A text style

- **WHEN** a token `typography.data` has family `Example Sans`, size `12px`, weight 400, line height 1.3333, letter spacing `0px` and an extension `fontVariantNumeric: "tabular-nums"`
- **THEN** the output has `--typography-data-font-family: "Example Sans";`, `-font-size: 12px;`, `-font-weight: 400;`, `-line-height: 1.3333;`, `-letter-spacing: 0px;` and `-font-variant-numeric: tabular-nums;`

#### Scenario: Missing or unknown property

- **WHEN** a typography token has no `fontSize`, or has a key `fontStyle`
- **THEN** `TokenError` names the token and the property

### Requirement: Shadow tokens

A token of type `shadow` SHALL be written as one CSS variable holding a `box-shadow` value in the order `[inset ]offsetX offsetY blur spread color`, with `spread` defaulting to `0px`. An array value SHALL become comma-separated layers in the given order and SHALL NOT be empty. A color field MAY be an alias, written as a `var()` reference.

#### Scenario: Layers and aliases

- **WHEN** a token `effect.focus-ring` has two layers whose colors are the aliases `{color.surface-canvas}` and `{color.accent-fill}`
- **THEN** the output is `--effect-focus-ring: 0px 0px 0px 2px var(--color-surface-canvas), 0px 0px 0px 4px var(--color-accent-fill);` with the layers' own offsets and blur

#### Scenario: A dark override of one shadow

- **WHEN** a dark file changes the color of one shadow
- **THEN** only that variable appears in the dark blocks

### Requirement: Alias targets

An alias inside a composite field SHALL point at a plain token (not a typography or shadow token). A whole-value alias on a `typography` token SHALL be an error. A whole-value alias on a `shadow` token SHALL point at a shadow token.

#### Scenario: Alias to a composite inside a field

- **WHEN** a shadow color is an alias to a typography token
- **THEN** `TokenError` names the token and the target

### Requirement: Other object values are rejected

An object or array value on a token whose type is not `typography` or `shadow` SHALL be an error naming the token and the type. A string in a composite or extension that contains `;`, `{`, `}`, a newline or `/*` SHALL be an error naming the token.

#### Scenario: Unsupported composite

- **WHEN** a token of type `border` has an object value
- **THEN** `TokenError` names the token and `border`

#### Scenario: Closing a declaration

- **WHEN** a font family is `Geist; } body { display: none`
- **THEN** `TokenError` names the token and no CSS is produced

### Requirement: Code syntax must match the CSS name

A token that carries `$extensions["com.figma.codeSyntax"].WEB` SHALL have a value equal to `var(--<dotted path joined with dashes>)`. A difference SHALL be an error that names the token, the value in the file and the CSS name.

#### Scenario: Matching

- **WHEN** `color.surface-canvas` carries `var(--color-surface-canvas)`
- **THEN** the conversion succeeds

#### Scenario: A drifted name

- **WHEN** `color.surface-canvas` carries `var(--color-canvas)`
- **THEN** `TokenError` names `color.surface-canvas`, `var(--color-canvas)` and `--color-surface-canvas`

### Requirement: No two tokens share a CSS name

Two tokens that produce the same CSS variable name SHALL be an error naming both token paths. The committed tokens SHALL produce the same output as before.

#### Scenario: A collision

- **WHEN** the token `typography.data` and a token `typography.data-font-size` both exist
- **THEN** `TokenError` names both and the variable `--typography-data-font-size`

### Requirement: The mapping is documented

`docs/catalog.md` SHALL describe the typography and shadow mapping, the alias rules and the code syntax check, and SHALL NOT call these tokens unsupported.

#### Scenario: Docs match the code

- **WHEN** `docs/catalog.md` is read
- **THEN** it names the variable suffixes of a typography token and the shadow value order, and a test keeps the suffix list equal to the code
