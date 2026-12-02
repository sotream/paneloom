## MODIFIED Requirements

### Requirement: accent-illustration is illustration-only

`color.accent-illustration` SHALL exist in the light theme and generate `--color-accent-illustration`. `color.dark.json` SHALL give it the dark value `#FF6A3D` (the value of `accent-fill`, the placeholder Figma has) until the designer sends dark values for the illustrations. It SHALL be referenced only by the illustration files of `illustrations` and the module that draws them, never by a component's style, a control, a story's own markup or a screen, and its documentation SHALL say it is for illustrations only because it does not reach 3:1 on the light surfaces.

#### Scenario: Unused

- **WHEN** the source tree is searched for `accent-illustration` outside the token files, generated CSS, tests, docs, `packages/design-system/src/illustrations/` and the module that draws them
- **THEN** there is no match

#### Scenario: A dark placeholder

- **WHEN** the tokens are converted with `color.dark.json`
- **THEN** `--color-accent-illustration` is `#FF6A3D` in the dark blocks
