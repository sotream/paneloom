# CI gates and branch protection

A pull request is merged to `main` only when the jobs below pass or are skipped by `scope`. Branch protection requires one of them, `ci-ok`, which waits for all the others. The names are the job ids of `.github/workflows/ci.yaml` (no job sets `name:`, so GitHub shows the id). A test (`packages/backend/test/ops-docs.test.ts`) fails when this list and the workflow differ, so a new job cannot be left off the list; another (`packages/backend/test/repo.test.ts`) fails when `ci-ok` does not wait for every other job.

The workflow has no checkout action. Each job clones with plain git and gives `GITHUB_TOKEN` to the `clone` and `fetch` commands as a scoped HTTP header (the `http.extraheader` setting of that git command only, given with `-c`), so the token is not in the remote URL or in `.git/config` while a pull request's tests run. `packages/backend/test/repo.test.ts` ("CI credentials") fails on a token in a URL, on a git command without the header, on `git push` and on a checkout action without `persist-credentials: false`.

## Required checks

| Check | What it proves |
| --- | --- |
| `ci-ok` | The only check to require in the GitHub settings. Runs always, after every other job, and fails when one failed or was cancelled; a skipped job is fine. `integration` cannot be required by name: it is split in four and reports as `integration (1)` to `integration (4)` when it runs, and as `integration` when it is skipped. |
| `scope` | Decides which jobs a change needs. When it fails, the jobs that depend on it are skipped, and `ci-ok` is red because `scope` failed. |
| `check` | Lint, types, unit tests, build, scripted eval. Always runs. |
| `audit` | `pnpm audit --audit-level=high` and `scripts/scan-secrets.sh`. Always runs. |
| `integration` | `pnpm test:integration` against a digest-pinned PostgreSQL service, including the upgrade test of a store written by the previous version. Skipped for a change that touches no server code. |
| `data` | The data package integration tests (own PostgreSQL containers). |
| `oidc-provider` | Sign-in against Keycloak 26.8.1. |
| `evals` | The evals package integration tests. |
| `eval-gate` | Runs only for a pull request that changes `packages/model/src/prompt.ts` or `catalog-description.ts`: the measured eval comparison that `docs/model.md` requires for a prompt change. |
| `image` | Build for amd64 and arm64, hadolint, Trivy, SBOM, image checks, read-only smoke test. |
| `manifests` | Compose, Kubernetes and ECS manifests, and the alert rules (`promtool check rules`). |
| `compose` | The Compose quick start end to end. |
| `restore` | `scripts/restore-test.sh`: a dump of the store is restored into a new database and served. |
| `store-upgrade` | `scripts/upgrade-store-test.sh`: a real PostgreSQL 18 Compose volume is upgraded to 19 (refusals, data, rollback, cleanup). Runs when `deploy/`, `scripts/upgrade-store*.sh` or the CI file change. |
| `a11y` | axe-core (WCAG 2.2 AA) over every Storybook story of the design system, light and dark, in the digest-pinned Playwright image; fails on a violation that is not in `packages/storybook/a11y/allowlist.json` and on an entry that no longer matches. Then the layout check (`packages/storybook/layout/run.ts`): the built canvas with a fake API, seven widths (1800, 1440, 1280, 1024, 800, 640, 320) in both themes, fails when a widget in the 12-column grid is not exactly `h` row units high (a long table, a note or a wide card note must not stretch it) or when anything inside a widget sticks out past its edges. Runs for a change under `packages/design-system/`, `packages/storybook/`, `packages/frontend/` or `packages/catalog/tokens/`. |

The `server` paths of `scope` (`packages/backend|catalog|data|model|evals`, `scripts/`, `deploy/postgres-init/`, `deploy/postgres-start/`) decide `integration`, `data`, `oidc-provider`, `evals` and `restore`. `deploy/postgres-init/` and `deploy/postgres-start/` are in the list because `compose-init.integration.test.ts` and `docs.test.ts` read their scripts.

A run on `main` is looked at too: after a merge the run for that commit is the proof, because branch protection cannot guard a push that already happened. The go-live gate "CI green on main" ([go-live.md](go-live.md)) is that look.

## Owner steps in the GitHub settings

Done by the owner in the browser, after the first green CI run (a check name appears in the picker only after the job has run in the repository). No script or workflow does them or calls the settings API. The menu wording follows the current GitHub UI and may differ a little; a private repository needs a plan that includes branch protection.

Owner decisions (2026-11-09): 0 required approvals, "Require branches to be up to date before merging" on.

1. Repository, Settings, Branches (or Rules, Rulesets): add a rule for the branch `main`.
2. Turn on "Require a pull request before merging". Required approvals: **0** (one maintainer; this is a choice, written down here).
3. Turn on "Require status checks to pass before merging" and add one check: `ci-ok`. Do not add the others: a job that runs in parts or is skipped changes its name, and the merge button would wait for it forever.
4. Turn on "Require branches to be up to date before merging" (**on**). It costs a rerun after each merge and stops two changes that pass alone from failing together.
5. Turn on "Do not allow bypassing the above settings", so the owner's own account is held to the list, and block force pushes and deletion of `main`.
6. Settings, General, Pull Requests: allow squash merging only (the project rule).
7. Settings, Code security: turn on Dependabot alerts, secret scanning and push protection when the plan has them.
8. Check: open a pull request that breaks a test on purpose, confirm the merge button is blocked, close it unmerged.

Done on 2026-12-23, at the owner's request, with a classic rule for `main`: `ci-ok` required, up to date on, 0 approvals, no bypass, no force push, no deletion. The check of step 8 is pull request #1240: one failing test, merge blocked, closed unmerged.

## Release workflow

`.github/workflows/release.yaml` builds, checks, signs and publishes the image on a `v*` tag. It is not a required check: it runs only on a tag or by hand, never on a pull request, and `ci.yaml` is not changed by it. A manual run on `main` with `publish` left off is a rehearsal: every check runs and nothing is written to the registry. It ran first for `v0.1.0` on 2026-12-23: a rehearsal, then the release. A manual run takes the workflow from `main` and builds the commit of the tag, so a fix of the workflow does not move the tag. A pushed `v*` tag publishes at once, with no rehearsal. Owner steps, done in the settings and never by an agent: a tag ruleset for `v*` (only the owner creates a tag; nobody moves or deletes one), optionally an Environment `release` with the owner as required reviewer (then `environment: release` is added to the `publish` job), the package visibility after the first release, and the first tag itself. The list after the release is "After the first release" in [release-checklist.md](release-checklist.md); the commands to verify an image are in [deploy-guide.md](deploy-guide.md).

## Storybook on GitHub Pages

`.github/workflows/pages.yaml` builds `@paneloom/storybook` on every push to `main` (or by hand) and publishes it to GitHub Pages (the link is in `README.md`). It is not a required check. The repository setting Pages has the source "GitHub Actions".
