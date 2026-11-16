## Why

The first build run of `add-skeleton-and-container` ended on its budget with the implementation on this branch (`feat/add-skeleton-and-container`) accepted by the reviewer but 41 of 369 hidden acceptance tests still failing, spread over the groups monorepo_skeleton, runtime_configuration, service_lifecycle, structured_logging, internal_store, container_image, deploy_examples and ci_pipeline. The reviewer also reported two real defects. This change finishes the job: it adds no new behaviour, it makes the original change true.

## What Changes

- Every requirement and scenario of `add-skeleton-and-container` holds against the implementation on this branch, checked by running them, not by reading them.
- The two reviewer findings are fixed (see `design.md`).

## Capabilities

### New Capabilities

- `conformance`: the original change holds in full; the two named defects are closed.

### Modified Capabilities

None. Where this change and `add-skeleton-and-container` differ, the original specification wins; this change only forbids partial delivery.

## Impact

Files already created by the first run, plus fixes. No new dependency unless a fix needs one. No change to `openspec/**`, `CLAUDE.md` or `docs/spec.md`.

## Out of scope

Everything the original change lists as out of scope.
