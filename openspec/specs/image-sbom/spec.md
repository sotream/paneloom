# image-sbom Specification

## Purpose
TBD - created by archiving change add-release-hardening. Update Purpose after archive.

## Requirements

### Requirement: A software bill of materials for the image

The CI `image` job SHALL generate an SPDX JSON software bill of materials for the amd64 image it scans, using a digest-pinned scanner image, and SHALL keep the file as a build artifact of the run. The job SHALL fail if the file is missing, is not valid JSON, has no `SPDXID`, or lists no packages. Nothing SHALL be signed, pushed or published.

#### Scenario: File is produced and valid

- **WHEN** the `image` job succeeds
- **THEN** an artifact with an SPDX document exists for the run, and the document lists packages of the image

#### Scenario: Empty result fails the job

- **WHEN** the scanner produces an empty or invalid document
- **THEN** the job fails

### Requirement: The checklist stays honest

`docs/release-checklist.md` SHALL list the SBOM as generated per run and the signing and publishing of images as still open.

#### Scenario: Checklist rows

- **WHEN** `docs/release-checklist.md` is read
- **THEN** one row says the SBOM is generated in CI, and another says signed and published images are open for the owner's registry
