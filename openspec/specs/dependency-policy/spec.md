# dependency-policy Specification

## Purpose
TBD - created by archiving change fix-dependency-advisories. Update Purpose after archive.

## Requirements

### Requirement: Advisories are resolved or recorded

The default branch SHALL have no advisory in `pnpm audit` that is neither fixed in `pnpm-lock.yaml` nor recorded as accepted risk with its reason. A fix SHALL NOT bypass the release-age policy (no `minimumReleaseAgeExclude`).

#### Scenario: glob is patched

- **WHEN** `pnpm-lock.yaml` is read after this change
- **THEN** every resolved `glob` is `14.0.2` or newer, and `pnpm audit` finds no vulnerability

#### Scenario: A dev-only dependency stays out of the image

- **WHEN** `pnpm why glob -r --prod` is run
- **THEN** it lists no package, so the runtime image does not contain `glob`
