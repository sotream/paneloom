## ADDED Requirements

### Requirement: Steps after the first release

`docs/release-checklist.md` SHALL have a section "After the first release" with a table of rows in the states `done`, `open: owner` and `open: later`, each with a reason and, for `done`, a path or job that exists. It SHALL list: replacing the placeholder image digest (`ghcr.io/sotream/paneloom@sha256:` and zeros) in `deploy/k8s/deployment.yaml`, `deploy/k8s/migrate-job.yaml`, `deploy/ecs/task-definition.json` and `deploy/ecs/migrate-task-definition.json` by the released digest in one pull request; updating the sentences that say nothing is published; setting the package visibility; running the verification commands of `docs/deploy-guide.md` against the published image; and flipping "Signed container images, SBOM published with them" to `done`. Until the first release the placeholders SHALL stay in `deploy/`, and no row SHALL be `done`.

#### Scenario: Rows

- **WHEN** the section is parsed
- **THEN** it has the five rows, each state is in the set, and none is `done` before a release exists

#### Scenario: Placeholders stay

- **WHEN** the four `deploy/` files are read before the first release
- **THEN** each image reference ends with 64 zeros

#### Scenario: The signed-image row is not claimed early

- **WHEN** the row "Signed container images, SBOM published with them" is read
- **THEN** it is not `done` while the checklist section's verification row is open
