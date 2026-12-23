## Why

`docs/spec.md` section 12 requires a multi-arch image with SBOM and provenance attestations and a keyless cosign signature, and `docs/release-checklist.md` lists "Signed container images, SBOM published with them" as `open: later` ("Needs a release pipeline and the owner's registry"). Today nothing is published: `.github/workflows/ci.yaml` builds both architectures but only to an OCI archive (`--output type=oci,dest=/tmp/image.tar`), scans and tests the amd64 image, and keeps an unsigned SPDX file as a 30-day build artifact. The deploy examples carry a placeholder digest (`ghcr.io/sotream/paneloom@sha256:` plus zeros in `deploy/k8s/deployment.yaml`, `deploy/k8s/migrate-job.yaml`, `deploy/ecs/task-definition.json`, `deploy/ecs/migrate-task-definition.json`), and there is no step-by-step guide from "I have the image" to a running service on EKS, ECS or Compose.

This change is **spec only**. It specifies a release workflow, a deployment guide and one release-checklist item. Nothing is built, pushed, tagged or released by it, and nothing is built from it until the owner approves it.

## Hard rules of this change (and of its implementation)

- No real publish, push, tag or release, and no change of package visibility, by any agent, at any point of the implementation. The repository stays private; the owner cuts the first release after opening it (`docs/release-checklist.md`, row "Repository visibility").
- No credential is created or touched; no `.env` is read. Verification is local and offline: `actionlint`, manifest checks (`kubectl kustomize`, `scripts/check-ecs.sh`, `docker compose config -q`), the docs and workflow tests. Nothing signs anything before the first real release, so the signature and attestation commands of the guide are verified by the owner against the first published image (a checklist item, below).
- Only the lead pulls Docker images. An agent that needs one asks first.

## What changes

1. **`.github/workflows/release.yaml` (new).** On a tag `v*` or `workflow_dispatch`: three jobs (`preflight`, `publish`, `release`), each with its own least permission. `publish` builds one candidate image for `linux/amd64` and `linux/arm64`, runs the image checks that `ci.yaml` already runs (hadolint, Trivy, SPDX plus `scripts/check-sbom.sh`, `scripts/check-image.sh`, `scripts/smoke-image.sh`) on **both** architectures before anything reaches GHCR, then promotes the very same digest to `ghcr.io/sotream/paneloom`, signs it keyless with cosign (GitHub OIDC), attaches the SBOM and SLSA provenance attestations and verifies its own signature. Tags: `v1.2.3`, `1.2`, `latest` (the last two only for a stable version that is the newest of its line, `latest` only for the newest stable version). `release` creates the GitHub release with the digest and the CHANGELOG section. See `design.md`.
2. **`docs/deploy-guide.md` (new)**, linked from `deploy/README.md`: build locally, push to your registry, pull the published image, verify signature and attestations, Kubernetes/EKS, ECS Fargate, PostgreSQL for the internal store, Compose. Every variable, probe and command in it is read from the code and the `deploy/` files (cited in `design.md`).
3. **Release checklist.** After the first release the placeholder digests in `deploy/k8s` and `deploy/ecs` are replaced by the first released digest, as a step of `docs/release-checklist.md` ("After the first release"). Not done now: the placeholders stay, and `deploy/` is not touched by this change.
4. **Small script change the pipeline needs.** `scripts/check-image.sh` asserts the labels of a build **without** arguments (`version` `0.0.0-dev`, `revision` `unknown`, `created` `1970-01-01T00:00:00Z`). A release image has real labels, so the script gets optional `EXPECT_VERSION`, `EXPECT_REVISION`, `EXPECT_CREATED` (default: today's values, so CI is unchanged). It is the only existing script the implementation edits.

## Capabilities

- New: `release-pipeline`, `deploy-guide`.
- Added requirements: `release-readiness` (after-first-release step, signed-image row), `deploy-examples` (README links the guide).
- Not modified: `ci-pipeline` (its "Nothing is published" scenario is about `ci.yaml` only and stays true; `release.yaml` is a separate file).

## Images an `act` run would pull. ASK THE LEAD BEFORE ANY `act` RUN.

`actionlint` is the verification of the workflow. `act` is not required, and cannot test the parts that matter (GitHub OIDC, keyless signing, GHCR, arm64 emulation of the hosted runner). If the lead wants a `--dry-run` or a run against a local registry, these are the images it would need; **no agent runs `act` or pulls any of them without the lead's go**:

| Image | Why | Pin |
| --- | --- | --- |
| act runner image for `ubuntu-24.04` (`catthehacker/ubuntu:act-24.04` by act's default mapping; the lead decides the `-P` mapping) | the job container | the lead picks; not in the repository |
| `moby/buildkit` (buildx `docker-container` driver, today an unpinned default in `ci.yaml`; the release pins it) | multi-arch build | pinned by digest in the workflow at implementation |
| `registry` (the local candidate registry) | build once, test, promote by digest | pinned by digest at implementation |
| `ghcr.io/sigstore/cosign/cosign` | sign, attest, verify | pinned by digest at implementation |
| `tonistiigi/binfmt@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0` | arm64 emulation (as in `ci.yaml`) | exists in `ci.yaml` |
| `hadolint/hadolint@sha256:32dac94127fd60b7b7e3fbfc65e1383b9b5e25c9bfd7b8536de7a539fe68a12d` | Dockerfile lint | exists in `ci.yaml` |
| `aquasec/trivy@sha256:790fd66d1697395d8693d1acaa1ea702406a20f109b6fc7bac8db623eca6c06c` | scan and SPDX | exists in `ci.yaml` |
| `postgres:18-alpine@sha256:10a5c69a83035ab5239f5620d708520e8b28f5aa1f2b20143e6024532edadfb5` | `scripts/smoke-image.sh` | exists in the script |
| `node:24-bookworm-slim@sha256:01d566e8d94d8c619591d78652babfccd3c6992a3dffa9ed5ab39e11cf6c70e9` and `gcr.io/distroless/nodejs24-debian12:nonroot@sha256:14d42e2511532589a7c7e01a753667a74fcc96266e137e8125006b87b0c32d0a` | the `Dockerfile` bases (the build also needs the npm registry) | exist in the `Dockerfile` |

An `act --dry-run` pulls at most the runner image; the rest are pulled only by a real run. The three "at implementation" digests do not exist yet: the implementer proposes them to the lead, who resolves them.

## Impact

- New files: `.github/workflows/release.yaml`, `docs/deploy-guide.md`. Edited: `deploy/README.md` (one link), `docs/release-checklist.md` (one section, one row), `docs/README.md` (index row), `scripts/check-image.sh` with a test, a new `scripts/release-preflight.sh` (the testable shell of the preflight job), tests under `packages/backend/test/` (tester). `CHANGELOG.md` gets an `[Unreleased]` entry; the release section is written by the owner at release time.
- GitHub Actions billing is off (`ci.yaml`, top comment; `docs/ci-gates.md`, "Paused"). The release workflow cannot run until it is back; this is stated in the guide and the checklist, not worked around.
- Owner steps (settings, never done by an agent, as in `docs/ci-gates.md`): a tag ruleset for `v*` (only the owner creates and nobody deletes or moves), optionally an Environment `release` with the owner as required reviewer, the GHCR package set to public after the first release, the first tag.
