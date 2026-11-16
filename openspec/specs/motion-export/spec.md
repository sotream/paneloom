# motion-export Specification

## Purpose
TBD - created by archiving change motion-tokens. Update Purpose after archive.

## Requirements

### Requirement: Duration tokens

A token of `$type: duration` with a string value SHALL be written as that string, unchanged.

#### Scenario: A duration

- **WHEN** `motion.motion-duration-fast` has `$type: duration` and value `"120ms"`
- **THEN** the output has `--motion-duration-fast: 120ms;`

### Requirement: Cubic bezier tokens

A token of `$type: cubicBezier` SHALL have a value that is an array of exactly four finite numbers, where the first and third are in the range 0 to 1 inclusive. It SHALL be written `cubic-bezier(a, b, c, d)` with the numbers as given. Any other value SHALL be an error that names the token.

#### Scenario: A valid curve

- **WHEN** `motion.motion-ease-standard` has `$type: cubicBezier` and value `[0.2, 0, 0, 1]`
- **THEN** the output has `--motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);`

#### Scenario: Not four numbers

- **WHEN** the value has three or five numbers
- **THEN** `TokenError` names the token and says it needs four numbers

#### Scenario: Not a number

- **WHEN** an item is a string, `null`, `NaN` or infinite
- **THEN** `TokenError` names the token and the item

#### Scenario: An x value out of range

- **WHEN** the first or third number is below 0 or above 1
- **THEN** `TokenError` names the token and says the x values must be between 0 and 1

#### Scenario: A y value out of range

- **WHEN** the second or fourth number is below 0 or above 1
- **THEN** the curve is accepted

#### Scenario: Not an array

- **WHEN** the value is a string or an object
- **THEN** `TokenError` names the token

### Requirement: Motion collection naming

A token whose path starts with the root `motion` SHALL be written with a CSS variable name that omits that root, as the root `dimension` is: `motion.motion-duration-fast` becomes `--motion-duration-fast`. The code syntax check SHALL compare with this name.

#### Scenario: A motion token

- **WHEN** `motion.motion-stagger` has code syntax `var(--motion-stagger)`
- **THEN** the output has `--motion-stagger: 60ms;` and no error

#### Scenario: The doubled name in code syntax

- **WHEN** a `motion` token carries code syntax `var(--motion-motion-stagger)`
- **THEN** `TokenError` reads `motion.motion-stagger: code syntax says var(--motion-motion-stagger) but the CSS name is --motion-stagger`
