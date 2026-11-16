## Why

GitHub reports one moderate Dependabot alert on `main` (alert 3, GHSA-3g3m-2fjr-6pw4, CVE-2026-118773): `glob` `>= 9.0.0, <= 14.0.1` keeps walking the file system after an `AbortSignal` has aborted the walk (availability only). The lock file resolves `glob@13.0.7`; the patched release is `14.0.2`. `pnpm audit` reports the same single finding and nothing else.

Findings of the investigation (nothing was installed or changed):

- Path: `@paneloom/storybook` (devDependency) > `@storybook/react-vite@10.6.5` > `@joshwooding/vite-plugin-react-docgen-typescript@0.7.0` > `glob@13.0.7` (declared range `^13.0.1`).
- Not in the runtime image. The `Dockerfile` ships `pnpm --filter @paneloom/backend deploy --prod`; `pnpm why glob -r --prod` finds no `glob`. GitHub labels the alert `runtime` because it cannot tell the prod graph from the dev graph.
- Not reachable. The vulnerable behaviour needs a caller that passes `signal` to `glob()` or `globStream()` with attacker-influenced patterns. The only caller is the docgen plugin of Storybook, run by a developer on a local build with fixed patterns and no `signal`. No service, request or user input reaches it.
- `pnpm audit` has no other finding. CI runs `pnpm audit --audit-level=high`, so a moderate finding does not fail CI; the alert stays open until the lock file changes.

## What Changes

- Add `glob: 14.0.3` to `overrides` in `pnpm-workspace.yaml` (next to `minimatch`), so the lock file resolves one `glob`, `14.0.3`, and no vulnerable copy remains.
- `14.0.3` is the newest patched version the release-age policy allows: published 2026-10-28 (11 days before this change). `14.0.2` (2026-10-27) is the first patched version; `14.0.4` (2026-11-06) is too new. No `minimumReleaseAgeExclude` is added.
- `glob` 14 depends on `minipass ^7.1.3`, `minimatch ^11.0.5` and `path-scurry ^3.0.0`, engines `18 || 20 || >=22` (the repository needs node 24). The existing override `minimatch: 11.0.1` is below `^11.0.5`; at implementation time it is raised to the newest `11.0.x` that satisfies both `glob` and the release-age policy, so `pnpm install` is clean. If the docgen plugin fails against glob 14 (it declares `^13.0.1`), the fallback is an accepted-risk note instead of the override (see design).

## Capabilities

### Added Capabilities

- `dependency-policy`: advisories on the default branch are resolved or recorded.

## Impact

`pnpm-workspace.yaml`, `pnpm-lock.yaml`. No runtime package, image or source file changes.
