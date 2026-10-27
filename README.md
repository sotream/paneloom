# Paneloom

Prompt-to-dashboard for your own data. Connect Postgres or upload a CSV, describe the dashboard you want in words, and an AI model assembles it from a fixed catalog of design-system components. The model never draws UI: it emits a structured description, and a validator lets only catalog-conformant output reach the canvas.

Status: private, early implementation. Group 1 (monorepo, backend service with health endpoints, hardened container image, deploy examples) is in place; the rest is not built yet. The technical spec is in [`docs/spec.md`](docs/spec.md).

## Run it

- Checks: `pnpm install && pnpm check` (lint, typecheck, unit tests; no Docker or PostgreSQL needed).
- Integration tests: `TEST_DATABASE_URL=postgres://... pnpm test:integration` (PostgreSQL 16+).
- Quick start with Docker: `docker compose -f deploy/compose.yaml up -d --build --wait`, then `http://127.0.0.1:8080/readyz`.
- Configuration reference: [`docs/configuration.md`](docs/configuration.md). Deployment notes: [`deploy/README.md`](deploy/README.md).

## Why it is different

- Dashboards are built by conversation, in minutes, and edited one widget at a time.
- Every number is traceable to the query behind it.
- The look is guaranteed to match the design system, because the model can only choose and configure catalog components.
- Read-only toward your data, by construction.
- Production-ready: one hardened container image that runs on Kubernetes, ECS or plain Docker.

## Design

<!-- Fill in before the repository is opened, with wording and contact details approved by the designer. -->
Design system, tokens and Figma file by Nina. Credit section to be completed with her approved text and contacts.

## Licence

To be decided before the first public release.
