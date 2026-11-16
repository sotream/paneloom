## Why

The design system is a translation of the designer's Figma file, and today the only way to look at a component is to run the whole app. The designer and the owner need to see each component, in both themes and in each state, and compare it with the Figma frames. The spec lists a Storybook intro for the design system as pending (docs/spec.md, group 7).

## What Changes

- A new workspace package `packages/storybook` with development dependencies only. It builds a static Storybook site and runs a dev server.
- One story file per exported component of `@paneloom/design-system`, with the states each component has, shown in light and dark through the `data-theme` attribute.
- Root scripts `pnpm storybook` and `pnpm build-storybook`.
- Telemetry is off by configuration; nothing is loaded from the network.
- `docs/design-system.md` and `CHANGELOG.md` describe it. The package-list guard in `packages/backend/test/repo.test.ts` is updated for the eighth package.

## Capabilities

### New Capabilities

- `design-system-docs`

## Impact

- `packages/storybook/`, root `package.json`, `pnpm-lock.yaml`, `packages/backend/test/repo.test.ts`, `docs/design-system.md`, `CHANGELOG.md`.
- No change to `packages/design-system`, `packages/frontend`, the Dockerfile, the image or the CI jobs.
- New development dependencies: Storybook and its transitive packages (licences in design.md).

## Out of scope

- Visual regression tests, interaction tests, Chromatic or any hosted Storybook.
- Embedding Figma frames (needs the network and a third-party iframe).
- Publishing the built site.
- Changing components or tokens.
