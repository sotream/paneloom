# Paneloom

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/paneloom-dark.svg">
  <img src="docs/images/paneloom-light.svg" alt="Paneloom" width="208">
</picture>

[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-4a4943?style=flat-square&labelColor=17181a)](LICENSE)
[![Status: early, public](https://img.shields.io/badge/status-early%20%C2%B7%20public-d4401a?style=flat-square&labelColor=17181a)](docs/release-checklist.md)
[![Node.js 26](https://img.shields.io/badge/node-26-4a4943?style=flat-square&labelColor=17181a)](docs/support.md)
[![TypeScript, strict](https://img.shields.io/badge/typescript-strict-4a4943?style=flat-square&labelColor=17181a)](docs/support.md)
[![PostgreSQL 19](https://img.shields.io/badge/postgresql-19-4a4943?style=flat-square&labelColor=17181a)](docs/support.md)

Prompt-to-dashboard for your own data. Connect PostgreSQL, MySQL or MariaDB, or upload a CSV, describe the dashboard you want in words, and an AI model assembles it from a fixed catalog of components. The model never draws UI: it answers with a structured description, a validator lets only catalog-conformant output through, and the app renders it. Every number can be traced to the query behind it, and Paneloom only ever reads your data.

**Status: public, early version.** It is licensed under Apache-2.0 (see [`LICENSE`](LICENSE)), a signed container image is published for each release ([`docs/deploy-guide.md`](docs/deploy-guide.md) says how to verify it), and by default it has one shared access token. Sign-in through an OpenID Connect provider with roles is built (`AUTH_MODE=oidc`, see [`docs/security.md`](docs/security.md)) and tested with Keycloak only. The screens are drawn with the design-system components (see [`docs/design-system.md`](docs/design-system.md)). See [`docs/release-checklist.md`](docs/release-checklist.md) for what is done and what is open. What must be true before production is in [`docs/go-live.md`](docs/go-live.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dashboard-dark.png">
  <img src="docs/images/dashboard-light.png" alt="The Paneloom app showing a dashboard called Support desk. A chat panel, Ask AI, with two questions and answers is on the left. The dashboard has a channel filter, three KPI cards (tickets, average resolution time, chat tickets, each with its change from the month before), a line chart of resolution time per week (fastest, average and slowest), a bar chart of tickets by channel and a table of recent slow tickets.">
</picture>

The screenshot is the whole page of the built app: the top bar, the chat panel and the dashboard. The data is the helpdesk seed of the eval suite ([`docs/model.md`](docs/model.md)) read through a read-only role; the widgets were placed through the API and the two chat turns were written into the throwaway database by hand, so no model was involved.

The components of the design system, in light and dark: [Storybook](https://sotream.github.io/paneloom/), built from `main`.

## Run it

You need Docker, `openssl` and a model that [Ollama](https://ollama.com) can serve.

```sh
git clone https://github.com/sotream/paneloom.git && cd paneloom
[ -f deploy/.env ] || (umask 077; printf 'PANELOOM_AUTH_TOKEN=%s\nPANELOOM_SECRET_KEY=%s\nPANELOOM_DB_PASSWORD=%s\nPANELOOM_SANDBOX_WRITER_PASSWORD=%s\nPANELOOM_SANDBOX_READER_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" > deploy/.env)
docker compose -f deploy/compose.yaml --profile ollama up -d --build --wait
docker compose -f deploy/compose.yaml exec ollama ollama pull llama3.1:8b
# then open http://127.0.0.1:8080 in a browser
```

The second line writes a fresh access token, encryption key and the three database passwords to `deploy/.env` (ignored by git) once; a second run keeps the file, because the key decrypts the credentials of your sources. There is no default token and no default password. Sign in with the value of `PANELOOM_AUTH_TOKEN` in that file ([`deploy/README.md`](deploy/README.md)). The app answers only on `127.0.0.1` and `localhost`; to reach it by another name set `PANELOOM_PUBLIC_URL` ([`docs/security.md`](docs/security.md)). Then connect a source, describe a dashboard and build it. Without the `ollama` profile, point `PANELOOM_OLLAMA_HOST` at an Ollama you already run. More options (Kubernetes, ECS, the bare image): [`docs/install.md`](docs/install.md).

For development: `pnpm install && pnpm check` (lint, typecheck, unit tests; no Docker or database needed). Integration tests need `TEST_DATABASE_URL`; see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## What it does

- Builds dashboards by conversation and edits them one widget at a time; asks a question when the request is ambiguous.
- Shows the SQL behind every widget and lets you undo an AI change.
- Reads PostgreSQL, MySQL or MariaDB through a read-only path, or a CSV you upload into a separate sandbox database.
- Shows what leaves your machine: the request text, table and column names, row counts and the distinct values of category columns go to the model (an admin can turn the last two off), sample values only if you turn them on, query results never. See [`docs/security.md`](docs/security.md).
- Runs as one hardened container (non-root, read-only filesystem) that fits Kubernetes, ECS and plain Docker.

## Documentation

Everything is indexed in [`docs/README.md`](docs/README.md). Start with:

- [How it works](docs/architecture.md)
- [Install](docs/install.md), [Configuration](docs/configuration.md), [Operations](docs/operations.md), [Upgrade](docs/upgrade.md)
- [Security model](docs/security.md) and [threat model](docs/threat-model.md)
- [HTTP API](docs/api.md), [The app](docs/ui.md), [Extending](docs/extending.md)
- [Changelog](CHANGELOG.md), [Security policy](SECURITY.md), [Contributing](CONTRIBUTING.md)

The technical specification is [`docs/spec.md`](docs/spec.md).

## Credits

Design — dokiart ([dokiart.com](https://dokiart.com)) · Engineering — [Andrii Prisniak](https://www.linkedin.com/in/andrii-prisniak/)

## Licence

Apache License 2.0, the full text is in [`LICENSE`](LICENSE). The copyright line and the credit for the authors are in [`NOTICE`](NOTICE).
