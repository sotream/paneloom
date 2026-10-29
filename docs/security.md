# Security model

What Paneloom does and does not protect, for people who run it. The attacker-by-attacker view with the tests behind it is in [threat-model.md](threat-model.md).

## Read-only by construction

There is no write path to your data in the code. The query language has no write form; the SQL text is checked before it runs; every session and every query is read-only; and a read-only database role is the last layer. Details and the five layers: [data-sources.md](data-sources.md). Use a read-only role anyway.

## What the model sees

The model gets the request text, the table and column names and types, and, only when you turn it on in Settings, up to five short sample values per column. It never gets query results. Columns you hide never contribute samples. Everything that comes from your database or from people is passed as data in marked blocks, and the model's answer is parsed as JSON, validated against the catalog and never executed or shown as markup. See [model.md](model.md).

A model that is not local is refused unless `MODEL_ALLOW_REMOTE=true`. The Settings screen shows the model, where it runs and what is sent.

## Secrets

- Source connection URLs are encrypted with AES-256-GCM (`SECRET_KEY`, the row id as associated data) and are never returned by the API, shown in the app or written to logs. Losing or changing `SECRET_KEY` makes stored sources unreadable: you must connect them again.
- `AUTH_TOKEN` is compared in constant time. It is shared by everyone who signs in: there are no users or roles yet. Anyone with the token can connect sources, read the data those sources expose and edit every dashboard. Treat it like a password and put the service behind your own access control if more than one person must be kept apart.
- Failed sign-ins are limited per client address (10 a minute by default) and requests per actor; see `docs/operations.md`. Behind a proxy set `TRUST_PROXY`.
- The audit log (`GET /api/v1/runs`) holds request text and executed SQL, never sample values, rows or model output.
- Secrets can be passed as files (`NAME_FILE`) for Kubernetes and ECS. Never put them in an image.

## The app

The backend serves the app with a strict Content Security Policy (no inline script or style, only its own origin), `X-Frame-Options: DENY`, `nosniff` and no referrer. The app makes requests to `/api/v1` only. Text from the model and from your data is rendered as text, never as HTML.

## What is not here yet

One shared token, no roles, no TLS in the service itself, no published signed image. Run it on a trusted network or behind a proxy that adds these. They are listed in [release-checklist.md](release-checklist.md).

## Reporting a vulnerability

Do not open a public issue. Follow [../SECURITY.md](../SECURITY.md).
