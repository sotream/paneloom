## Why

Release checklist row "WCAG 2.2 AA and light and dark checked in CI for the design system" is open. Nothing checks the components for accessibility failures (contrast, names, roles, target size) in either theme, so a regression shows only when a person looks.

## What Changes

- A new CI job `a11y` runs axe-core over every Storybook story of the design system, in the light and in the dark theme, against the static Storybook build, in a headless Chromium driven by Playwright. It fails on a violation that is not in a reviewed allowlist.
- A reviewed allowlist (`packages/storybook/a11y/allowlist.json`) holds the violations already known. Each entry names the story, theme, rule and a reason; an entry that no longer matches fails the job, so the list cannot go stale.
- Violations that are colour or token decisions (contrast) are not fixed in code: each goes to the designer's list in `docs/design-system.md` ("Open points for the designer") and to the allowlist as a reported exception. Every other violation is fixed in the implementation PR.
- Docs: `docs/ci-gates.md`, `docs/design-system.md`, `docs/release-checklist.md` (the a11y row becomes done with the implementation; the stale Figma row is corrected now).

## Capabilities

### New Capabilities

- `design-system-a11y`: the automated check.

## Impact

- `packages/storybook` (a runner script, the allowlist, three pinned dev dependencies), `.github/workflows/ci.yaml` (job and scope), `docs`. No change to the components in the spec PR; the implementation PR may fix non-colour violations it finds. No paid run.

## Out of scope

- Manual screen-reader and keyboard review; states only reachable by hover or by a pointer sequence the stories do not set up; the frontend app's own pages (the theme contrast test stays).
- Changing any designer token value.
