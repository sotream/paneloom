## ADDED Requirements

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

`color.accent-illustration` SHALL exist in the light theme and generate `--color-accent-illustration`. It SHALL NOT be referenced by any component, style, story or screen, and its documentation SHALL say it is for illustrations only because it does not reach 3:1 on the light surfaces.

#### Scenario: Unused

- **WHEN** the source tree is searched for `accent-illustration` outside the token files, generated CSS, tests and docs
- **THEN** there is no match

### Requirement: Old light literals are reported, not rewritten blindly

A repository search for the old light hex values and `rgba(103,100,92,…)` SHALL be run, and a hit SHALL be replaced by its variable only if it maps to exactly one token and is clearly that token written as a literal. Every other hit SHALL be listed in the pull request description with file and line and left unchanged. Dark-theme values SHALL NOT be changed.

#### Scenario: Ambiguous hit

- **WHEN** `#F8F6F1` or `#17181A` appears and could be more than one token
- **THEN** it is listed in the PR description and not replaced
