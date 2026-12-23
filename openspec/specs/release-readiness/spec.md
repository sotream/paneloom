# release-readiness Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: Release checklist

`docs/release-checklist.md` SHALL list every item of the release checklist of `docs/spec.md` section 11 ("licence, designer credit approved, threat model reviewed, secrets history scan, README with a screenshot or GIF, `docker compose up` verified from a fresh clone, security policy link working, branch protection on"), and the other open-source hygiene items (Dependabot, CI actions, Trivy and audit in CI, SECURITY, CONTRIBUTING, conduct, templates, changelog), each with a state `done`, `open: owner` (a decision or an action only the owner can take) or `open: later` (a later change), a one-line evidence or reason, and where it is `done`, the path or CI job that shows it. Items that this change makes true SHALL be `done`; licence, designer credit, a README screenshot (needs the designed look), repository visibility and branch protection SHALL be `open: owner` or `open: later` with the reason until the owner has done them or has had them done. It SHALL also list the production requirements of section 11 that are not built (OIDC and roles, rate limits and budgets, metrics and tracing, signed images and SBOM, support policy) as `open: later`.

#### Scenario: Every item has a state

- **WHEN** the checklist table is parsed
- **THEN** every row has one of the three states, a non-empty reason, and a path or job for each `done`

#### Scenario: Evidence exists

- **WHEN** every path named in a `done` row is resolved
- **THEN** each exists

#### Scenario: Owner items are not claimed

- **WHEN** a row needs a decision or an action of the owner that has not happened
- **THEN** it is not `done`

### Requirement: Secrets scan

`scripts/scan-secrets.sh` SHALL scan the tracked files and the whole git history for: private key headers (`-----BEGIN ... PRIVATE KEY-----`), cloud access key shapes (AWS `AKIA`/`ASIA` followed by 16 characters, GitHub tokens `ghp_`, `github_pat_`, Slack `xox`), and database or broker URLs that carry a password, except the documented dev values (`paneloom-dev-only`, `pw`, `ro`, `sbr`, and the values in `docs/` and test fixtures marked as such in an allow list file `scripts/scan-secrets.allow` with one line per entry and a reason). It SHALL print the kind of shape, the file and the commit, never the matched text, and exit `1` on any finding and `0` otherwise. The CI job `audit` SHALL run it. A test SHALL show that a planted private key header in a temporary repository is found, that an allow-listed value is not, and that the output does not contain the planted secret.

#### Scenario: Clean repository

- **WHEN** the script runs on this repository
- **THEN** it exits `0`

#### Scenario: Planted secret

- **GIVEN** a temporary git repository whose history has a file with a private key header
- **WHEN** the script runs there
- **THEN** it exits `1`, names the shape, the file and the commit, and its output does not contain the key text

#### Scenario: Allow list

- **GIVEN** a temporary repository with a URL whose password is an allow-listed value
- **WHEN** the script runs there
- **THEN** it exits `0`

### Requirement: The audit backlog is written down

`docs/release-checklist.md` SHALL have a section "Backlog from the security audit" with a table of the findings that are known and not fixed, each with its id, a one-line description without steps to exploit it, the state `open: later` and where it is: L6 (the repair prompt rebuild cost) and L12 (no pagination on the dashboard, version and token lists).

#### Scenario: Backlog rows

- **WHEN** the section is read
- **THEN** it has rows for L6 and L12 with the state `open: later`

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
