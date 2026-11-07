# Release checklist

What stands between this repository and opening it, and what is only a promise in `docs/spec.md` section 11.
States: `done` (with the path or CI job that shows it), `open: owner` (a decision or an action only the owner can
take) and `open: later` (needs its own change). The CI jobs named below run on every code change that reaches `main` (see "What CI runs" in `CONTRIBUTING.md`); a pull request runs the ones its files can affect. Nothing here is `done` unless the evidence is in the repository.

## Before opening the repository (spec section 11)

| Item | State | Evidence or reason |
| --- | --- | --- |
| Licence chosen (D4) | done | Apache-2.0: `LICENSE` has the full text and the README names it (owner's decision, 2026-11-07). Still open: the copyright line, that is how the designer is named next to the owner (a `NOTICE` file); see D4 in `docs/spec.md`. |
| Designer credit approved | open: owner | The wording is approved and in `README.md`, `AUTHORS` and `docs/README.md` (approved by her on 2026-11-07, no email, no Figma link). Still open: the Storybook intro, when Storybook exists; the copyright line, decided with the licence (D4). |
| Threat model reviewed | open: owner | Written in `docs/threat-model.md` and kept honest by `packages/backend/test/docs.test.ts`; a review by the owner is still needed. |
| Secrets history scan | done | `scripts/scan-secrets.sh` (tree and history, test in `packages/backend/test/scan-secrets.test.ts`), run by the CI job `audit`. It knows only a few shapes: a floor, not a guarantee. |
| README with a screenshot or GIF | open: later | Needs the designed look (group 5); `README.md` is written without one. |
| `docker compose up` verified from a fresh clone | done | `scripts/smoke-compose.sh`, run by the CI job `compose`. |
| Security policy link working | open: owner | `SECURITY.md` exists; the link and private reporting can only be checked once the repository is public. |
| Branch protection on | open: owner | A repository setting. |
| Repository visibility | open: owner | The repository stays private until the owner opens it. |

## Open-source hygiene

| Item | State | Evidence or reason |
| --- | --- | --- |
| Dependabot | done | `.github/dependabot.yml` (npm, docker, docker-compose, github-actions). |
| CI actions pinned | done | `.github/workflows/ci.yaml` uses no third-party action; its one action, actions/upload-artifact (GitHub's own), is pinned by commit SHA; tool images are pinned by digest. |
| Trivy, hadolint and dependency audit in CI | done | `.github/workflows/ci.yaml` jobs `image` (Trivy, hadolint) and `audit`. |
| Secret scanning by the host | open: owner | A GitHub repository setting; `scripts/scan-secrets.sh` is the check that runs in CI meanwhile. |
| SECURITY, CONTRIBUTING, code of conduct | done | `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`. |
| Issue and pull request templates | done | `.github/ISSUE_TEMPLATE/bug.yml`, `.github/ISSUE_TEMPLATE/feature.yml`, `.github/pull_request_template.md`. |
| Changelog | done | `CHANGELOG.md`. |
| Fonts and assets self-hosted | done | `packages/frontend/test/build.test.ts` fails on any external URL in the built app. |
| Figma-derived tokens and components published with the designer's consent | open: owner | Consent is hers to give (D4); nothing derived from the Figma file is in the repository yet. |

## Production requirements (spec section 11)

| Item | State | Evidence or reason |
| --- | --- | --- |
| Public versioned schemas of the catalog and the dashboard | done | `packages/catalog/schema/dashboard.v1.schema.json`, `packages/catalog/schema/catalog.v1.json`, `docs/catalog.md`. |
| Documented HTTP API (OpenAPI) | done | `docs/api.md`, `packages/backend/src/api/openapi.ts`. |
| Configuration by environment, documented, fail-fast | done | `docs/configuration.md`. |
| Internal store migrations | done | `packages/backend/migrations/`. |
| Backup and restore guidance | done | `docs/operations.md`. |
| Stateless, any number of replicas | done | `deploy/k8s/deployment.yaml`, `deploy/README.md`. |
| Structured logs, health and readiness | done | `deploy/README.md` (probes), `docs/operations.md`. |
| Query and model-call audit log | done | `packages/backend/src/api/runs.ts`, `docs/api.md` (`GET /api/v1/runs`). |
| No telemetry by default | done | `CONTRIBUTING.md`, `docs/security.md`. |
| Install, security model, threat model, upgrade, extension guides | done | `docs/install.md`, `docs/security.md`, `docs/threat-model.md`, `docs/upgrade.md`, `docs/extending.md`. |
| Embedding guide and published `<DashboardCanvas>` package | open: later | The canvas lives in `packages/frontend`; publishing it is a later change. |
| OIDC or SSO, API tokens, roles | done | `packages/backend/test/access.integration.test.ts`, `docs/security.md`. Tested against an in-process fake issuer and against Keycloak (`packages/backend/test/oidc-provider.integration.test.ts`, CI job `oidc-provider`); no other provider is tested. |
| Rate limits | done | `packages/backend/test/limits.test.ts`, `docs/operations.md`. Per replica; there are no per-user identities until access control. |
| Per-source query budgets, model token budgets | done | `packages/backend/test/budgets.integration.test.ts`, `docs/operations.md`. Off by default. |
| Metrics and tracing hooks | done | `packages/backend/test/metrics.test.ts`, `docs/operations.md`. Prometheus text and `traceparent`; no tracing SDK. |
| SBOM for the image | done | The CI job `image` writes an SPDX document for the scanned amd64 image, `scripts/check-sbom.sh` checks it and it is kept as the build artifact `sbom-spdx` for 30 days. Not signed, not published. |
| Signed container images, SBOM published with them | open: later | Needs a release pipeline and the owner's registry. |
| Support policy | done | `docs/support.md`, linked from `SECURITY.md`; a docs test keeps its Node and PostgreSQL versions true. It promises nothing beyond the latest commit of `main` until a first release. |
| WCAG 2.2 AA and light and dark checked in CI for the design system | open: later | Group 5. The interim app theme has a contrast test (`packages/frontend/test/theme.test.ts`). |
| Docs site (D7) | open: later | Tooling not chosen. |
