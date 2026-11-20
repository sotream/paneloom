## Why

The owner decided on 20 Nov 2026 to move the runtime and the toolchain from Node.js 24 to Node.js 26, the current LTS (v26.13.1 "Lithium", released 2026-11-10). `docs/spec.md` (section 9, "Still open for the owner") lists "the runtime stays on Node 24" as open; this change records the decision and carries it through every pinned place. Node 26 bundles undici 8.x, which fixes the `setTypeOfService` EINVAL that hits our integration runs on Node 24.22.1 (undici 7.30.1).

## What changes

- `.nvmrc` becomes `26`; the root `package.json` `engines.node` becomes `>=26`; `@types/node` becomes the latest 26 release (`26.6.6`, exact, in the root and the eight package manifests) and `pnpm-lock.yaml` follows.
- `Dockerfile`: `deps` and `build` stages use `node:26-trixie-slim`, the `runtime` stage uses `gcr.io/distroless/nodejs26-debian13:nonroot`, both by digest. Distroless publishes Node 26 for Debian 13 only (there is no `nodejs26-debian12`), so the build stage moves to Debian 13 as well to keep the same glibc.
- `.github/workflows/ci.yaml`: the `NODE_IMAGE` env and the four `container:` lines use `node:26-trixie@sha256:...`; the four steps named "Node 24" become "Node 26" and download `node-v26.13.1-linux-x64.tar.xz` with its SHA-256 (five steps in all, see tasks).
- Docs and tests that state the version: `README.md` badge, `CONTRIBUTING.md`, `docs/support.md`, `docs/operations.md`, `scripts/restore-test.sh` comment, `.trivyignore` comment, `packages/backend/test/repo.test.ts`, `packages/backend/test/scripts.test.ts`.
- Spec deltas: `container-image` (Dockerfile structure) and `monorepo-skeleton` (Workspace layout) name Node 26.
- After approval, the orchestrator edits the open-items line of `docs/spec.md` (about line 147). That is not part of this change's implementation.
- If #512 (readiness probe over `node:http`) is merged, a task reverts the probe to `fetch`.

## Impact

- Runtime and CI move one LTS line forward; no application feature changes, no new dependency, no API change.
- Native dependencies: none (esbuild is disabled in `pnpm-workspace.yaml`; the lockfile has no node-gyp or prebuilt-binary package), so no rebuild risk.
- Image base moves from Debian 12 to Debian 13: new glibc, new libssl3 package; the `.trivyignore` entries tied to the Debian 12 base are re-checked.
- Anyone running the repo locally needs Node 26 (`nvm use`); the support page says so.
- Merged OpenSpec changes (for example `release-images`, which quotes the old digests) are history and are not edited.
