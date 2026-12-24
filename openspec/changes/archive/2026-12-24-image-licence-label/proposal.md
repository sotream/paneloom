## Why

The image label `org.opencontainers.image.licenses` says `NOASSERTION`, written before the licence was chosen. The project is under Apache-2.0 since 2026-11-07, and scanners and registries show the label.

The label `org.opencontainers.image.base.name` holds a digest of the base image that nobody updates: dependency updates change the `FROM` line only, so the label of `v0.1.0` names an older digest than the one it was built on.

## What Changes

- `.licenses` is `Apache-2.0`.
- `.base.name` is the name and tag of the runtime base, without a digest. The exact digest is in the build provenance, which is signed.
- A test compares the label with the `FROM` line, so the two cannot drift apart.

`v0.1.0` keeps its labels; a published image is never replaced.

## Capabilities

### Modified Capabilities

- `container-image`: the values of the two labels.

## Impact

`Dockerfile`, `scripts/check-image.sh`, two test files in `packages/backend/test`. No product code.
