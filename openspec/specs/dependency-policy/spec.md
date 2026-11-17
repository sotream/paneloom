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

### Requirement: The release-age policy is written down

`pnpm-workspace.yaml` SHALL set `minimumReleaseAge` to at least 1440 (minutes) and SHALL NOT set `minimumReleaseAgeExclude`. `.github/dependabot.yml` SHALL set `cooldown.default-days` to at least 7 for each ecosystem it updates. A test SHALL fail when either is missing or lower.

#### Scenario: Value and cooldown

- **WHEN** `pnpm-workspace.yaml` and `.github/dependabot.yml` are parsed
- **THEN** `minimumReleaseAge` is at least 1440 and every update has `cooldown.default-days` of at least 7
