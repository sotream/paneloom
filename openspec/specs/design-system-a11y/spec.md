# design-system-a11y Specification

## Purpose
TBD - created by archiving change design-system-a11y-ci. Update Purpose after archive.

## Requirements

### Requirement: Every story is checked for accessibility in both themes

CI SHALL run axe-core with the WCAG tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` over every story of the static Storybook build of `packages/storybook`, once in the light and once in the dark theme, in a headless Chromium driven by Playwright, and SHALL fail on any violation that has no entry in `packages/storybook/a11y/allowlist.json`. The check SHALL be offline after install: the build SHALL be served from `127.0.0.1`, no browser SHALL be downloaded at run time, no telemetry SHALL be sent, and a request to any other origin SHALL fail the run. The dependencies (`axe-core`, `@axe-core/playwright`, `playwright-core`) SHALL be pinned to exact versions, and the CI job SHALL run in a container image pinned by digest.

#### Scenario: A new violation

- **WHEN** a story in the dark theme has a colour-contrast violation that is not in the allowlist
- **THEN** the job fails and prints the story, the theme, the rule, the impact, the failing selector and the help URL

#### Scenario: Both themes

- **WHEN** the job runs
- **THEN** every story of the build is opened with `theme:light` and with `theme:dark`, and each result names its theme

#### Scenario: No network

- **WHEN** a story requests a URL that is not on the local origin
- **THEN** the run fails

### Requirement: The allowlist is reviewed and cannot go stale

An allowlist entry SHALL name a story id, a theme, an axe rule id and a reason that points to the open point in `docs/design-system.md`. A violation SHALL match an entry on story, theme and rule. The job SHALL fail for an allowlist entry that matches no violation. A violation that is a colour or token decision SHALL be listed under "Open points for the designer" and allowlisted; no token value SHALL be changed by this check. Any other violation SHALL be fixed in code, not allowlisted.

#### Scenario: A known exception

- **WHEN** a story has a contrast violation with an allowlist entry for its story, theme and rule
- **THEN** the job does not fail for it

#### Scenario: A fixed exception

- **WHEN** an allowlist entry no longer matches any violation
- **THEN** the job fails and names the entry, so it is removed

#### Scenario: A code defect

- **WHEN** a story has a button without an accessible name
- **THEN** it is fixed in the component and no allowlist entry is added

### Requirement: The check runs where it can be relied on

The job SHALL run for a change under `packages/design-system/`, `packages/storybook/` or `packages/catalog/tokens/`, for a change to the root manifests or the workflow, and on every push to `main` that is not documentation only. It SHALL NOT be part of `pnpm check`; the matching of violations against the allowlist and the report SHALL be unit tested in `pnpm check`.

#### Scenario: A docs-only change

- **WHEN** a pull request changes only files under `docs/`
- **THEN** the `a11y` job is skipped and counts as passed

#### Scenario: A design-system change

- **WHEN** a pull request changes `packages/design-system/src/Tooltip.tsx`
- **THEN** the `a11y` job runs
