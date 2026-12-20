# Release checklist

What stands between this repository and opening it, and what is only a promise in `docs/spec.md` section 11.
States: `done` (with the path or CI job that shows it), `open: owner` (a decision or an action only the owner can
take) and `open: later` (needs its own change). What stands between a green repository and production is in [go-live.md](go-live.md); nothing runs in production until every gate there is `done`. The CI jobs named below run on every code change that reaches `main` (see "What CI runs" in `CONTRIBUTING.md`); a pull request runs the ones its files can affect. Nothing here is `done` unless the evidence is in the repository.

## Before opening the repository (spec section 11)

| Item | State | Evidence or reason |
| --- | --- | --- |
| Licence chosen (D4) | done | Apache-2.0: `LICENSE` has the full text and the README names it (owner's decision, 2026-11-07). The copyright line and the designer's name next to the owner are in `NOTICE` (agreed by both, 2026-11-07); D4 in `docs/spec.md`. |
| Designer credit approved | done | The wording is approved by her (2026-11-07, no email, no Figma link) and is in `README.md`, `AUTHORS`, `docs/README.md` and `NOTICE` (copyright line, agreed in writing). The Storybook introduction page (`packages/storybook/stories/Introduction.stories.tsx`) carries the same credit text. |
| Threat model reviewed | open: owner | Written in `docs/threat-model.md` and kept honest by `packages/backend/test/docs.test.ts`; a review by the owner is still needed. |
| Secrets history scan | done | `scripts/scan-secrets.sh` (tree and history, test in `packages/backend/test/scan-secrets.test.ts`), run by the CI job `audit`. It knows only a few shapes: a floor, not a guarantee. |
| README with a screenshot or GIF | done | `README.md` shows the whole page of the app (top bar, chat panel, dashboard) in light and dark (`docs/images/dashboard-light.png`, `dashboard-dark.png`, 1440 px wide, from a built app on the helpdesk eval seed; no token or connection string in them). Retake them when the look changes. |
| `docker compose up` verified from a fresh clone | done | `scripts/smoke-compose.sh`, run by the CI job `compose`. |
| Security policy link working | open: owner | `SECURITY.md` exists; the link and private reporting can only be checked once the repository is public. |
| Branch protection on | open: owner | A repository setting. The exact steps and the required checks are in [ci-gates.md](ci-gates.md); this stays open until the owner says they are done and the failing-pull-request check was made. |
| Repository visibility | done | The repository is public (the owner switched it; this change merges after that). |

## Open-source hygiene

| Item | State | Evidence or reason |
| --- | --- | --- |
| Dependabot | done | `.github/dependabot.yml` (npm, docker, docker-compose, github-actions). It does not read image references inside workflow YAML or scripts: the digests in `.github/workflows/release.yaml`, `.github/workflows/ci.yaml` and `scripts/smoke-image.sh` are bumped by hand and compared before a release. |
| CI actions pinned | done | `.github/workflows/ci.yaml` uses no third-party action; its one action, actions/upload-artifact (GitHub's own), is pinned by commit SHA; tool images are pinned by digest. |
| Trivy, hadolint and dependency audit in CI | done | `.github/workflows/ci.yaml` jobs `image` (Trivy, hadolint) and `audit`. |
| Secret scanning by the host | open: owner | A GitHub repository setting; `scripts/scan-secrets.sh` is the check that runs in CI meanwhile. |
| SECURITY, CONTRIBUTING, code of conduct | done | `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`. |
| Issue and pull request templates | done | `.github/ISSUE_TEMPLATE/bug.yml`, `.github/ISSUE_TEMPLATE/feature.yml`, `.github/pull_request_template.md`. |
| Changelog | done | `CHANGELOG.md`. |
| Fonts and assets self-hosted | done | `packages/frontend/test/build.test.ts` fails on any external URL in the built app. |
| Figma-derived tokens and components published with the designer's consent | done | She agreed in writing on 2026-11-14 to publish the tokens and components with the repository under Apache-2.0 and `NOTICE`. The token export (`packages/catalog/tokens/export/`, unchanged) and the components that follow her frames are published with it; the Figma file itself stays private and no Figma file or frame link is committed. |

## Production requirements (spec section 11)

| Item | State | Evidence or reason |
| --- | --- | --- |
| Public versioned schemas of the catalog and the dashboard | done | `packages/catalog/schema/dashboard.v2.schema.json`, `packages/catalog/schema/catalog.v2.json`, `docs/catalog.md`. |
| Documented HTTP API (OpenAPI) | done | `docs/api.md`, `packages/backend/src/api/openapi.ts`. |
| Configuration by environment, documented, fail-fast | done | `docs/configuration.md`. |
| Internal store migrations | done | `packages/backend/migrations/`. |
| Backup and restore guidance | done | `docs/operations.md`; the restore is tested by `scripts/restore-test.sh` (CI job `restore`). |
| Stateless, any number of replicas | done | `deploy/k8s/deployment.yaml`, `deploy/README.md`. |
| Structured logs, health and readiness | done | `deploy/README.md` (probes), `docs/operations.md`. |
| Query and model-call audit log | done | `packages/backend/src/api/runs.ts`, `docs/api.md` (`GET /api/v1/runs`). |
| No telemetry by default | done | `CONTRIBUTING.md`, `docs/security.md`. |
| Install, security model, threat model, upgrade, extension guides | done | `docs/install.md`, `docs/security.md`, `docs/threat-model.md`, `docs/upgrade.md`, `docs/extending.md`. |
| Embedding guide and published `<DashboardCanvas>` package | open: later | The canvas lives in `packages/frontend`; publishing it is a later change. |
| OIDC or SSO, API tokens, roles | done | `packages/backend/test/access.integration.test.ts`, `docs/security.md`. Tested against an in-process fake issuer and against Keycloak (`packages/backend/test/oidc-provider.integration.test.ts`, CI job `oidc-provider`); no other provider is tested. |
| Rate limits | done | `packages/backend/test/limits.test.ts`, `docs/operations.md`. Per replica; there are no per-user identities until access control. |
| Per-source query budgets, model token budgets | done | `packages/backend/test/budgets.integration.test.ts`, `docs/operations.md`. Off by default. |
| Metrics and tracing hooks | done | `packages/backend/test/metrics.test.ts`, `docs/operations.md`, `deploy/monitoring/paneloom.rules.yaml`. Prometheus text and `traceparent`; no tracing SDK. Alert rules and a runbook, checked by `promtool` in CI. |
| SBOM for the image | done | The CI job `image` writes an SPDX document for the scanned amd64 image, `scripts/check-sbom.sh` checks it and it is kept as the build artifact `sbom-spdx` for 30 days. Not signed, not published. |
| Signed container images, SBOM published with them | open: owner | The pipeline is `.github/workflows/release.yaml` (checks both platforms, promotes one digest to GHCR, signs keyless, attaches SBOM and provenance) and the guide is `docs/deploy-guide.md`; it has never run. It needs the first tag and the post-release verification below, and is `done` only when the row "Verify the published image" in "After the first release" is. |
| Support policy | done | `docs/support.md`, linked from `SECURITY.md`; a docs test keeps its Node and PostgreSQL versions true. It promises nothing beyond the latest commit of `main` until a first release. |
| WCAG 2.2 AA and light and dark checked in CI for the design system | done | CI job `a11y`: axe-core over every story in both themes (`docs/design-system.md`, "Accessibility check"). Known findings are reported to the designer and allowlisted; a tool covers only part of WCAG, so a person's keyboard and screen-reader review stays a separate step. The interim app theme has a contrast test (`packages/frontend/test/theme.test.ts`). |
| Docs site (D7) | open: later | Tooling not chosen. |

## After the first release

Nothing is published yet, so no row here is `done`. The release is cut by the owner after the repository is public (keyless signing writes the repository name to the public Rekor log). Until then the placeholder digests stay in `deploy/` and the sentences that say nothing is published stay true.

| Item | State | Evidence or reason |
| --- | --- | --- |
| Replace the placeholder digest | open: owner | In `deploy/k8s/deployment.yaml`, `deploy/k8s/migrate-job.yaml`, `deploy/ecs/task-definition.json` and `deploy/ecs/migrate-task-definition.json`: put the released digest (from the GitHub release) in all four, in one pull request. `kubectl kustomize deploy/k8s`, `scripts/check-ecs.sh` and the CI job `manifests` stay green. |
| Update the sentences that say nothing is published | open: owner | `deploy/README.md` (top), `docs/install.md`, `docs/upgrade.md`, `docs/support.md` and the header of `CHANGELOG.md`. |
| Set the package visibility | open: owner | A GHCR package setting. Then check an anonymous `docker pull` and `cosign verify`. |
| Verify the published image | open: owner | Run the commands of `docs/deploy-guide.md` ("Verify the image") once against the published image and write the date and digest here. It is the only test of keyless signing there will be. |
| Flip "Signed container images, SBOM published with them" to `done` | open: owner | With `.github/workflows/release.yaml` and `docs/deploy-guide.md` as evidence, after the row above. |

## Before every release

- Run `pnpm --filter @paneloom/evals test:aw` (Docker, and the network the first time): it loads AdventureWorks pinned by sha256 into a throwaway container, checks `packages/evals/seeds/adventureworks.schema.json` against a fresh introspection and the expected numbers of the `aw-*` cases. It is not part of the pull-request CI (owner, 2026-11-22). A `download_changed` failure means a pinned file changed upstream: the owner decides about a new pin before the release.

## Backlog from the security audit

Known and not fixed. Each needs its own change; none is a way in today.

| Finding | State | What |
| --- | --- | --- |
| L6 | done | (fixed: the sizes are computed once, `packages/model/src/prompt.ts`) Building a repair prompt rebuilds the whole message list for every table count and issue count, which can block the event loop for seconds on a wide schema; the sizes should be computed once. |
| L12 | done | (fixed: `limit` and `offset` on the three lists, a dashboard keeps its newest 500 versions) The dashboard, version and token lists have no pagination, and versions of a dashboard grow without limit. |
