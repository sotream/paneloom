# deploy-guide Specification

## Purpose
The guide that takes a reader from the published or a self-built image to a running service, and says how to verify the image.

## Requirements

### Requirement: The deploy guide

`docs/deploy-guide.md` SHALL give, step by step: building the image locally for `linux/amd64` and `linux/arm64`; pushing it to the reader's own registry (GHCR and ECR); pulling the published image; verifying its signature and attestations with `cosign verify` and `cosign verify-attestation` using the issuer and the anchored identity regexp of `release-pipeline`; the internal PostgreSQL store; Kubernetes and EKS with `deploy/k8s`; ECS on Fargate with `deploy/ecs`; and Compose on a single host. Every file path, environment variable, probe path and command it names SHALL exist in the repository (`docs/configuration.md`, `deploy/`, `packages/backend/src/cli.ts`). It SHALL contain no secret value: placeholders only, and the secret placeholders SHALL be ones the service refuses at start.

#### Scenario: References resolve

- **WHEN** the file paths and variable names in the guide are extracted
- **THEN** each file exists and each variable is documented in `docs/configuration.md`

#### Scenario: Kubernetes steps

- **WHEN** the Kubernetes section is read
- **THEN** it overrides the image by digest with a kustomize `images:` entry, creates the Secret `paneloom-database` with the keys `database-url`, `auth-token`, `secret-key`, sets `PUBLIC_URL`, runs the `paneloom-migrate` Job to completion before the rollout, names the probes `/startupz`, `/livez`, `/readyz`, says the probe paths are not routed from outside, and says to set the ingress class of the controller (the AWS Load Balancer Controller for an ALB)

#### Scenario: ECS steps

- **WHEN** the ECS section is read
- **THEN** it puts `DATABASE_URL`, `AUTH_TOKEN` and `SECRET_KEY` in Secrets Manager (SSM as an alternative), describes the execution role and the task role, registers and runs the migration task (`command: ["migrate"]`) and waits for it before updating the service, uses the container health check `paneloom healthcheck`, sets the ALB target group health check, and gives the `ARM64` setting for Graviton

#### Scenario: Compose

- **WHEN** the Compose section is read
- **THEN** it runs a published image through an override file that replaces `build` by an `image` reference by digest, and keeps `PANELOOM_AUTH_TOKEN` and `PANELOOM_SECRET_KEY` generated, not written in the file

#### Scenario: PostgreSQL claims

- **WHEN** the guide says how the store connection is encrypted
- **THEN** the claim is limited to what was tested against a PostgreSQL with TLS for the `DATABASE_URL` path of `packages/backend/src/store/pool.ts`, and it does not say that the default `verify-full` of data sources applies to the store

#### Scenario: Verification instructions

- **WHEN** the guide's `cosign verify` line is read
- **THEN** it pins `--certificate-oidc-issuer https://token.actions.githubusercontent.com` and the anchored regexp, uses a digest and not a tag, and says what a pass and a fail mean
