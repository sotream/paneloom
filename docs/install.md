# Install

## What you need

- Docker (or a Kubernetes or ECS cluster) to run the image. The signed image is published as `ghcr.io/sotream/paneloom` ([releases](https://github.com/sotream/paneloom/releases)); pull it by digest and verify it ([deploy-guide.md](deploy-guide.md)), or build it from this repository with the `Dockerfile` at the root.
- PostgreSQL 16 or newer for the internal store (dashboards, source records, settings, audit log). Compose starts one for you. Use a database of its own: Paneloom creates its tables in it.
- A model. The only provider today is Ollama, on this machine or reachable from the service. Use a model that follows JSON instructions well (7B to 8B and up); see [model.md](model.md).
- For CSV upload: a second database (the sandbox) with two roles, one that may create schemas and one that only reads. It must not be the internal store. See [configuration.md](configuration.md) (`SANDBOX_WRITER_URL`, `SANDBOX_READER_URL`). Without them CSV upload is off. A file is loaded in a bounded way: at most 50 MiB, 1,000,000 rows, 200 columns, 30,000,000 cells (rows times columns) and 64 KiB per cell; one file at a time per replica (a second upload answers `429 csv_busy`). Loading a 50 MiB file takes up to about 200 MiB of memory at its peak, which fits the 256Mi limit of `deploy/k8s/deployment.yaml` (the base process uses about 50 MiB).
- Two secrets: `AUTH_TOKEN` (the access token) and `SECRET_KEY` (encrypts stored source credentials; to change it later see "Rotating `SECRET_KEY`" in `docs/operations.md`). Generate both with `openssl rand -hex 32`; the Compose quick start also needs three database passwords (`openssl rand -hex 16`); a placeholder or a pattern such as all zeros is refused at startup.

## Docker Compose (local)

```sh
[ -f deploy/.env ] || (umask 077; printf 'PANELOOM_AUTH_TOKEN=%s\nPANELOOM_SECRET_KEY=%s\nPANELOOM_DB_PASSWORD=%s\nPANELOOM_SANDBOX_WRITER_PASSWORD=%s\nPANELOOM_SANDBOX_READER_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" "$(openssl rand -hex 16)" > deploy/.env)
docker compose -f deploy/compose.yaml --profile ollama up -d --build --wait
docker compose -f deploy/compose.yaml exec ollama ollama pull llama3.1:8b
```

The Compose file starts the service, PostgreSQL and (with the profile) Ollama, applies migrations at start (`AUTO_MIGRATE`), and publishes the app on `127.0.0.1:8080` only. The first line writes a generated `PANELOOM_AUTH_TOKEN`, `PANELOOM_SECRET_KEY` and the three database passwords (`PANELOOM_DB_PASSWORD`, `PANELOOM_SANDBOX_WRITER_PASSWORD`, `PANELOOM_SANDBOX_READER_PASSWORD`) to `deploy/.env` (ignored by git) only if the file is missing: Compose requires all five, there is no default, and the service refuses placeholder values. Keep the file; the key decrypts the stored source credentials. Sign in with the token in it. An install made before this change keeps its old database passwords inside the volume: put them in `deploy/.env`, or change them first with `ALTER ROLE` (see [../deploy/README.md](../deploy/README.md). The app answers only for the host names `127.0.0.1` and `localhost`: set `PANELOOM_PUBLIC_URL` to reach it by another name (see [security.md](security.md)). Details and variables: [../deploy/README.md](../deploy/README.md).

If Ollama already runs on your machine, skip the profile and set `PANELOOM_OLLAMA_HOST` (and `PANELOOM_OLLAMA_MODEL` if you use another model).

## Kubernetes and ECS

`deploy/k8s` (kustomize) and `deploy/ecs` (Fargate task definitions and service) are examples that use the same image. The image reference in them is the published `v0.1.0`, pinned by digest; to run your own build, push it and put its digest there. Create the Secret yourself (`deploy/k8s/secret.example.yaml` shows the keys). Run `paneloom migrate` before a new version takes traffic and do not use `AUTO_MIGRATE` with several replicas. See [operations.md](operations.md), [../deploy/README.md](../deploy/README.md) and the step-by-step [deploy-guide.md](deploy-guide.md).

## The bare image

```sh
docker build -t paneloom:local .
docker run --rm -p 127.0.0.1:8080:8080 \
  -e DATABASE_URL=... -e AUTH_TOKEN=... -e SECRET_KEY=... -e AUTO_MIGRATE=true -e PUBLIC_URL=... \
  --read-only --cap-drop ALL paneloom:local
```

The image runs as a non-root user, needs no writable path, and serves the app and the API on port 8080 (`PORT`). Put TLS and any outer authentication in front of it: the service speaks plain HTTP. Set `PUBLIC_URL` to the address people use (for example `https://paneloom.example.com`); without it the service answers only the loopback names `localhost`, `127.0.0.1` and `[::1]` and refuses every other `Host` with `421` (see [security.md](security.md)). Keep `/livez`, `/readyz` and `/startupz` off the public network.

## Sign-in with an identity provider

With `AUTH_MODE=oidc` map your groups to roles with `OIDC_ROLE_MAP`. A person in no mapped group has no access: the app shows "No access" and the API answers `403`. Set `OIDC_DEFAULT_ROLE=viewer` only if every account of your provider may read every dashboard. See [security.md](security.md).

## First sign-in

Open the address, sign in with `AUTH_TOKEN`. Token mode is for one person or a trusted team: anyone with the token is an admin (use `AUTH_MODE=oidc` for people). The token is kept in the browser tab only and is gone when the tab closes. The first screen is Sources.

## Connect a source

Create a read-only role first; the script is in [data-sources.md](data-sources.md). Then in Sources choose "Connect PostgreSQL" and give a name, the connection (host, port, database, user and password, or a connection URL with a user and a password; the dialog of this version still asks for a key and a URL, the fields come with its next change) and, if needed, a schema. The connection is stored encrypted and is never shown again. Paneloom works read-only even with a writable role, but the role is the last layer of defence, so use a read-only one.

**The connection is encrypted and verified by default.** For every host except `localhost`, `127.0.0.1` and `::1` the SSL mode is `verify-full` (the server's certificate is checked, and the name in it): a server with a public certificate needs nothing more; a server with a private or self-signed certificate needs its CA certificate (PEM, `caCertificate` in the API), or SSL mode `no-verify` ("Encrypt without verifying"), which encrypts but does not stop a man-in-the-middle. **The Compose database, and any database without TLS that is not on `localhost`, fails the first test** (it is reached by its service name, for example `postgres`, or by `host.docker.internal`, and the official image has no TLS): choose SSL mode `disable` ("Disable" under Advanced) if you trust the network; in a connection URL that is `?sslmode=disable`. `disable` sends the password and the data without encryption.

Or choose "Upload CSV": the file goes to the sandbox database. Formulas are not run.

## Settings

"Settings" shows where your data goes. By default the model sees the request text and table and column names. Sample values are off; turn them on only if the model is yours or you accept that they leave the machine. "Columns to hide" removes columns everywhere. A model that is not local needs `MODEL_ALLOW_REMOTE=true` on the server. See [security.md](security.md).
