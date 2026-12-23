## Why

`docs/ci-gates.md` tells the owner to require the check `integration`. That job is a matrix of four since the split, so it reports as `integration (1)` to `integration (4)`, and as plain `integration` only when `scope` skips it. Requiring the plain name blocks every pull request with server code; requiring the four names blocks every pull request without it.

## What Changes

- A job `ci-ok` in `ci.yaml` that waits for every other job, always runs, and fails when one failed or was cancelled. A skipped job is fine.
- Branch protection requires `ci-ok` alone. The document and its tests say so.
- A test fails when a job is not in the `needs` of `ci-ok`.

## Capabilities

### Modified Capabilities

- `ci-gates`: the required check is `ci-ok`; the other jobs are required through it.

## Impact

`.github/workflows/ci.yaml`, `docs/ci-gates.md`, `CONTRIBUTING.md`, two tests in `packages/backend/test`. No product code. No repository setting is changed.
