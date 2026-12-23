# release-pipeline Specification

## Purpose
How a tag becomes a published release: what is checked, what is signed, and what may never be overwritten.

## Requirements

### Requirement: Release workflow triggers, jobs and permissions

`.github/workflows/release.yaml` SHALL run on a push of a tag matching `v*` and on `workflow_dispatch` with the inputs `tag` (required) and `publish` (boolean, default false), and on nothing else (no `pull_request`, `pull_request_target`, `workflow_run`, `issue_comment` or `repository_dispatch`). It SHALL have top-level `permissions: contents: read`, `concurrency` with a fixed group and `cancel-in-progress: false`, and three jobs: `preflight` (`contents: read`), `publish` (`contents: read`, `packages: write`, `id-token: write`) and `release` (`contents: write`). No job SHALL have another permission, and `contents: write` SHALL be in `release` only. `secrets.GITHUB_TOKEN` SHALL be the only secret reference. A dispatch run SHALL fail unless it was started on `refs/heads/main` and the named tag already exists.

#### Scenario: Triggers

- **WHEN** the workflow is parsed
- **THEN** `on` has exactly `push.tags` equal to `['v*']` and `workflow_dispatch`

#### Scenario: Least privilege per job

- **WHEN** the `permissions` of the three jobs are read
- **THEN** they equal the sets above, and `id-token` and `packages` occur only in `publish`

#### Scenario: Dispatch from a branch

- **GIVEN** a dispatch started on a branch other than `main`
- **WHEN** `preflight` runs
- **THEN** it fails and `publish` and `release` do not run

#### Scenario: Dry run

- **GIVEN** a dispatch on `main` with an existing tag and `publish` false
- **WHEN** the run ends
- **THEN** every check of "Build once, check, then promote" ran, no step logged in to `ghcr.io`, and no signature, tag or release exists

### Requirement: Tag, commit and changelog checks

`preflight` SHALL fail the run, before any job with a write right starts, unless: the tag matches the SemVer pattern with a `v` prefix of `design.md` decision 3; the tag's commit is an ancestor of `origin/main`; `CHANGELOG.md` at that commit has a heading `## [VERSION] - YYYY-MM-DD` with a non-empty body of at most 100,000 bytes (GitHub refuses a longer release text, and only after the image is published) and nothing but blank lines between `## [Unreleased]` and it. The tag and the dispatch input SHALL reach a script only through `env:`. `VERSION` (the tag without `v`) SHALL be the `VERSION` build argument, the commit SHA the `REVISION` and the commit time the `CREATED` argument.

#### Scenario: Malformed tag

- **WHEN** the tag is `vfoo`, `v1.2`, `v01.2.3` or `v1.2.3;id`
- **THEN** `preflight` fails with a message naming the pattern

#### Scenario: Tag on a side branch

- **WHEN** the tag points to a commit that is not an ancestor of `origin/main`
- **THEN** `preflight` fails with "not on main"

#### Scenario: Changelog

- **WHEN** the heading for the version is missing, or its body is empty or too long, or entries remain under `[Unreleased]`
- **THEN** `preflight` fails

### Requirement: Build once, check, then promote

`publish` SHALL build one multi-platform image for `linux/amd64` and `linux/arm64` from the repository `Dockerfile` into a local registry on the runner, with `--provenance=mode=max`, and SHALL, for each platform, pull that digest and run Trivy (`--ignore-unfixed --severity HIGH,CRITICAL --exit-code 1` with `.trivyignore`), write and check an SPDX file with `scripts/check-sbom.sh`, run `scripts/check-image.sh` with the release labels, and run `scripts/smoke-image.sh`. hadolint SHALL run on the `Dockerfile`. Until all of these pass for both platforms, no login to `ghcr.io` SHALL happen and nothing SHALL be written to it. No step SHALL use `continue-on-error` or `|| true`. The image pushed to `ghcr.io` SHALL be that digest, copied (`imagetools create`), not rebuilt, and the job SHALL assert that the digest at `ghcr.io` equals the checked one.

#### Scenario: A failing check on one platform

- **GIVEN** the arm64 image fails `check-image.sh`
- **WHEN** the job runs
- **THEN** it fails before the login step and `ghcr.io` holds nothing new

#### Scenario: Same digest

- **WHEN** the promotion step ends
- **THEN** `docker buildx imagetools inspect ghcr.io/sotream/paneloom:vX.Y.Z` reports the digest the checks ran on

#### Scenario: Release labels

- **GIVEN** the build arguments of tag `v1.2.3`
- **WHEN** `scripts/check-image.sh` runs with `EXPECT_VERSION=1.2.3`, `EXPECT_REVISION` and `EXPECT_CREATED` set
- **THEN** it passes only if the three labels equal them; with none set it behaves as before (`0.0.0-dev`, `unknown`, `1970-01-01T00:00:00Z`)

### Requirement: Tags and what moves them

The version tag `vX.Y.Z` SHALL never be overwritten: when it already exists in the registry, or the existence check fails for any reason other than "not found", the job SHALL fail. `X.Y` and `latest` SHALL be set only after the signature and attestations of the digest were verified in the same job. `X.Y` SHALL be set only for a stable version that is the highest patch of its line, and `latest` only for a stable version that is the highest stable version. A version with a pre-release part SHALL get its exact tag only. `docker logout` SHALL run even when the job fails.

#### Scenario: Older line

- **GIVEN** `v1.2.0` is released and `v1.1.9` is tagged
- **WHEN** the run ends
- **THEN** the image has the tags `v1.1.9` and `1.1`, and `latest` and `1.2` are unchanged

#### Scenario: Pre-release

- **WHEN** the tag is `v1.3.0-rc.1`
- **THEN** only `v1.3.0-rc.1` is pushed and the GitHub release is marked pre-release

#### Scenario: Re-run

- **GIVEN** a finished release
- **WHEN** "Re-run all jobs" is used
- **THEN** `publish` fails at the existing-tag check and changes nothing

### Requirement: Keyless signature and attestations

`publish` SHALL sign, with cosign keyless through the GitHub OIDC token, the index digest and each platform manifest digest (by digest, never by tag), SHALL attach the SPDX document of each platform as a `spdxjson` attestation and the SLSA provenance of each platform as a provenance attestation to that platform's manifest digest, and SHALL verify all of them in the same job with the issuer `https://token.actions.githubusercontent.com` and a certificate identity regexp anchored to `https://github.com/sotream/paneloom/.github/workflows/release.yaml@refs/` followed by `tags/v` and a SemVer, or `heads/main`. The OIDC token SHALL be requested by the signing steps only.

#### Scenario: Verification passes

- **WHEN** `cosign verify` with that issuer and regexp is run on the digest
- **THEN** it exits `0`

#### Scenario: Another workflow or repository

- **WHEN** the regexp is matched against `https://github.com/someone/paneloom/.github/workflows/release.yaml@refs/tags/v1.2.3` and against `https://github.com/sotream/paneloom/.github/workflows/ci.yaml@refs/heads/main`
- **THEN** neither matches

### Requirement: Third-party actions and pinning

Every `uses:` in `release.yaml` SHALL be a GitHub first-party action pinned by a 40-hex commit SHA with a version comment, and the workflow SHALL use no `docker/*`, `sigstore/*` or other third-party action (the exception of `design.md` decision 2 only when recorded in the file header). Every container image it runs SHALL be referenced by `@sha256:` and 64 hex characters. It SHALL clone with plain `git` and the `http.extraheader` of the single command, as `ci.yaml` does, and SHALL use no cache action.

#### Scenario: Pinned

- **WHEN** every `uses:` value and image reference is read
- **THEN** each matches the pattern

### Requirement: GitHub release

`release` SHALL create the GitHub release for the tag with the image digest, the pull and verify commands, the tags, and the CHANGELOG section of the version, SHALL attach the SPDX files, SHALL mark a pre-release as such, and SHALL fail rather than edit a release that exists. It SHALL create no tag and upload no image.

#### Scenario: Release notes

- **WHEN** the release of `v1.2.3` is read
- **THEN** it shows `ghcr.io/sotream/paneloom@sha256:` with the published digest, a `cosign verify` command and the text of `## [1.2.3]` of `CHANGELOG.md`

### Requirement: Nothing is published by the implementation

The change that implements this spec SHALL NOT push an image, create a tag or a release, change a package's visibility, or run the workflow on GitHub, and its verification SHALL be local and offline (`actionlint`, the tests, manifest checks).

#### Scenario: Review of the pull request

- **WHEN** the pull request of the implementation is read
- **THEN** it holds no tag, no release, and no setting change, and says which images the lead pulled, if any
