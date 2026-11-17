## ADDED Requirements

### Requirement: The job token is not left in the clone

No workflow SHALL put `GITHUB_TOKEN` in a remote URL, in `.git/config` or in a git credential setting. Every `git clone` and `git fetch` of a workflow SHALL pass it as `-c "http.https://github.com/.extraheader=..."` of that command only, the value being built in the step from the token given as the step's `env`. No workflow SHALL run `git push`. A use of `actions/checkout` SHALL set `persist-credentials: false`.

#### Scenario: Every workflow

- **WHEN** each file of `.github/workflows/` is read
- **THEN** no URL contains `secrets.`, no line has `x-access-token:${{`, every git command that clones or fetches carries the scoped header, there is no `git push`, and any `actions/checkout` has `persist-credentials: false`

## MODIFIED Requirements

### Requirement: Dependabot

`.github/dependabot.yml` SHALL configure weekly updates for the ecosystems `npm` (the pnpm workspace root), `docker` (the `Dockerfile`), `docker-compose` (`deploy`) and `github-actions`, each with `cooldown.default-days` of at least 7.

#### Scenario: Ecosystems

- **WHEN** `.github/dependabot.yml` is parsed
- **THEN** `updates[].package-ecosystem` contains `npm`, `docker`, `docker-compose` and `github-actions`, each with `schedule.interval` `weekly` and `cooldown.default-days` of at least 7
