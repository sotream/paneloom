## Why

The owner decided on 21 Nov 2026 to raise the image size limit from 250 MB to 350 MB. On Node 26 (`node-26`) the distroless `nodejs26-debian13` base is larger (the Node binary grew from 119 MB to 150 MB, the Debian 13 libraries from 27 MB to 35 MB). On a Docker with the containerd image store, `docker image inspect .Size` reads 293.5 MB for the Node 26 image; the main branch's Node 24 image reads 285.7 MB there. The exported filesystem is 215 MB (Node 24: 204 MB).

## What Changes

- The image size limit is 350 MB (`350000000` bytes of `docker image inspect --format '{{.Size}}'`) instead of 250 MB: `scripts/check-image.sh`, the `container-image` and `static-serving` requirements, `docs/spec.md` section 12 decisions.

## Capabilities

### Modified Capabilities

- `container-image`: the Size scenario of "Runtime image contents".
- `static-serving`: "Variable, image and documents".

## Impact

`scripts/check-image.sh`, `docs/spec.md` (the decisions line, owner-approved), tests that assert the limit, if any.
