## ADDED Requirements

### Requirement: The release-age policy is written down

`pnpm-workspace.yaml` SHALL set `minimumReleaseAge` to at least 1440 (minutes) and SHALL NOT set `minimumReleaseAgeExclude`. `.github/dependabot.yml` SHALL set `cooldown.default-days` to at least 7 for each ecosystem it updates. A test SHALL fail when either is missing or lower.

#### Scenario: Value and cooldown

- **WHEN** `pnpm-workspace.yaml` and `.github/dependabot.yml` are parsed
- **THEN** `minimumReleaseAge` is at least 1440 and every update has `cooldown.default-days` of at least 7
