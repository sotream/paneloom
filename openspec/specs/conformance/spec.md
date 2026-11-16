# conformance Specification

## Purpose
TBD - created by archiving change finish-skeleton-and-container. Update Purpose after archive.

## Requirements

### Requirement: The original change holds in full

The implementation SHALL satisfy every requirement and every scenario of `add-skeleton-and-container`. A scenario SHALL be treated as passing only after the command it describes has been run and its result matches the stated outcome.

#### Scenario: Every scenario of the original change

- **GIVEN** the specification files under `openspec/changes/add-skeleton-and-container/specs/`
- **WHEN** each scenario is executed as written
- **THEN** its outcome matches, for all ten capabilities

### Requirement: Kubernetes manifests lint clean

The rendered manifests of `deploy/k8s/` SHALL pass `kube-linter` with the repository's `.kube-linter.yaml` without excluding any security check, including `no-anti-affinity` for a Deployment with two or more replicas.

#### Scenario: Anti-affinity present

- **WHEN** `kubectl kustomize deploy/k8s` is rendered
- **THEN** the Deployment has `spec.template.spec.affinity.podAntiAffinity` with a preferred rule keyed on `kubernetes.io/hostname`, and `topologySpreadConstraints` is still present

#### Scenario: Checks stay on

- **WHEN** `.kube-linter.yaml` is read
- **THEN** it excludes none of `no-anti-affinity`, `run-as-non-root`, `no-read-only-root-fs` and `drop-net-raw-capability`

### Requirement: Shutdown never resets an accepted request

On `SIGTERM` the service SHALL close only idle connections at once. A connection on which a request has started SHALL receive a complete response before it is closed. Remaining connections SHALL be force-closed only when `SHUTDOWN_TIMEOUT` has expired.

#### Scenario: Request in the parse stage

- **GIVEN** a client has opened a connection and sent the request line of `GET /readyz` but not yet the final empty line of its headers
- **WHEN** the service receives `SIGTERM` and the client then completes the headers
- **THEN** the client receives a complete HTTP response, not a reset

#### Scenario: Idle keep-alive connection

- **GIVEN** a client holds an idle keep-alive connection and no request is in progress
- **WHEN** the service receives `SIGTERM`
- **THEN** the connection is closed and the process exits `0` within 2 seconds
