# dimension-export Specification

## Purpose
TBD - created by archiving change add-dimension-export. Update Purpose after archive.

## Requirements

### Requirement: Dimension collection naming

A token whose path starts with the root `dimension` SHALL be written with a CSS variable name that omits that root: `dimension.space-1` becomes `--space-1`. Tokens under every other root SHALL keep the root in the name. The code syntax check SHALL compare `$extensions["com.figma.codeSyntax"].WEB` with the name produced by this rule.

#### Scenario: A spacing token

- **WHEN** a token `dimension.space-1` has value `"4px"` and code syntax `var(--space-1)`
- **THEN** the output has `--space-1: 4px;` and no error

#### Scenario: Other roots keep their name

- **WHEN** a token `color.surface-canvas` has code syntax `var(--color-surface-canvas)`
- **THEN** the output has `--color-surface-canvas` as before

#### Scenario: A number token

- **WHEN** `dimension.layout-columns` has `$type: number` and value `12`
- **THEN** the output has `--layout-columns: 12;` without a unit

#### Scenario: The old name in code syntax

- **WHEN** a `dimension` token carries code syntax `var(--dimension-space-1)`
- **THEN** `TokenError` reads `dimension.space-1: code syntax says var(--dimension-space-1) but the CSS name is --space-1`
