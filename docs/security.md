# Security model

What Paneloom does and does not protect, for people who run it. The attacker-by-attacker view with the tests behind it is in [threat-model.md](threat-model.md).

## Read-only by construction

There is no write path to your data in the code. The query language has no write form; the SQL text is checked before it runs; every session and every query is read-only; and a read-only database role is the last layer. Details and the five layers: [data-sources.md](data-sources.md). Use a read-only role anyway.

## What the model sees

The model gets the request text, the table and column names and types, the distinct values of category columns (a text column with at most 20 distinct values of at most 64 characters, for example a status or a kind; read from the first 10 000 non-null rows; on by default, an admin turns it off in Settings as "Send category values") and, only when you turn it on in Settings, up to five short sample values per column. It never gets query results. A column you hide, and a column whose name looks sensitive (password, token, key, card, ssn ...), is left out entirely: the model gets neither its name nor its type, and a model answer that names one is refused as an unknown column (so it can never be saved or shown); the run refuses a stored query that reads one (`column_hidden`) as a second layer, and the compiler refuses it too. Hiding a column also stops a hand save of a widget over it. Columns you hide, columns that look sensitive (password, token, key, card ...) columns whose name suggests personal data (e-mail, phone, any name, address, ip, birth, salary ...), free-text columns (subject, body, description, comment, note, message, text, title, summary, content) and people columns (owner, assignee, agent, manager, rep, author, reviewer, approver, created_by, updated_by) never contribute category values; hidden and sensitive-looking columns never contribute samples either. A value can still be sensitive in a column whose name does not look it: list that column in Settings to hide it. Everything that comes from your database or from people is passed as data in marked blocks, and the model's answer is parsed as JSON, validated against the catalog and never executed or shown as markup. See [model.md](model.md).

A model that is not local is refused unless `MODEL_ALLOW_REMOTE=true`. The Settings screen shows the model, where it runs and what is sent.

## What the assistant conversation holds

Each dashboard has one conversation (`GET` and `POST /api/v1/dashboards/{id}/chat`, table `dashboard_messages`), kept in the internal store with the dashboard and deleted with it (also when a source is deleted with its dashboards). It holds the person's messages and the assistant's answers: the text, the widgets a turn changed, the options of a question and the widgets of a removal proposal. Like the request that made a dashboard, a message is visible to everyone who can open the dashboard, a `viewer` included (the owner decided one thread per dashboard, not per person; the panel says so under the box). The author is shown by label only (cut before an `@`) and `you`, never an id. What goes to the model on a turn: the message, the last 12 messages of the thread, the title and widgets of the dashboard (the selected widget only, with the ids, components and layouts of the others, when one is selected; these are the stored description, never a result row), the schema and, under the settings, the category values and samples, as for a generation. A model answer cannot remove anything: a removal is a proposal that the person applies by saving the dashboard without those widgets, and a pinned field of a widget still cannot change. A dashboard keeps at most 500 messages. The audit log writes one entry of kind `chat` per turn (request text, widget id, model, prompt ids, never the answer); a turn that changes the dashboard is also a version with the message as its request, so the message is part of "Copy for AI" for the widgets it changed.

## What "Copy for AI" holds

`POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` builds two texts for a person to paste into another AI tool. It compiles the stored query and runs nothing; the only thing read from the source is its schema. The text holds the widget's title and assumptions, its SQL with the parameters filled in (so a value that is in a filter, a name for example, is in the text), the source's name as stored, and the tables, columns and logical types without the columns Settings redact. It never holds a sample value or a result row, whatever `includeSamples` is. For a CSV source the technical schema name (`csv_<hex>`) is left out. The request that made the dashboard and the instructions of AI edits are kept with the version (the audit log has the same text for admins) and are part of the text for every role, a `viewer` included (the owner decided that the request is not secret from people who can open the dashboard); a dashboard with no stored request has none. The Ask AI panel says so under its message box: "Your request is kept with the dashboard and is visible to everyone who can open it." The text is for another tool you choose: it leaves Paneloom when you paste it.

## Secrets

- Source connection URLs are encrypted with AES-256-GCM (`SECRET_KEY`, the row id as associated data) and are never returned by the API, shown in the app or written to logs. Losing or changing `SECRET_KEY` makes stored sources unreadable: you must connect them again.
- A placeholder or weak `AUTH_TOKEN` or `SECRET_KEY` stops the service at startup, with an error that names the variable (never the value) and says `openssl rand -hex 32`. Refused: a value that contains `dev-only`, `not-a-real`, `replace-me`, `changeme`, `change-me`, `your-token` or `your-secret` (token), a token with fewer than 8 distinct characters, and a key whose 32 bytes have fewer than 8 distinct values (all zeros, one repeated byte, a short pattern). This is a guard against the values that appear in documentation and examples, not a strength meter: generate both with `openssl rand -hex 32`.
- `AUTH_TOKEN` is compared in constant time. In the default `token` mode it is shared by everyone who signs in and acts as `admin`: anyone with it can connect sources, read the data those sources expose and edit every dashboard. Treat it like a password. For more than one person use `AUTH_MODE=oidc` (below).

## The Host header

The service answers only requests whose `Host` header names it, so a web page cannot reach a local or private instance through DNS rebinding (the page's own domain is made to resolve to `127.0.0.1`, which makes the browser treat the instance as the page's own origin, with the page's `Host`). A request with another `Host` is answered `421` with `{ "error": "misdirected_request" }`, before authentication and before any route.

- Allowed: the host of `PUBLIC_URL` (with its port when it has one; case does not matter) and the loopback names `localhost`, `127.0.0.1` and `[::1]` on any port.
- `PUBLIC_URL` unset: only the loopback names. This is the Compose quick start, which publishes on `127.0.0.1:8080` only.
- Set `PUBLIC_URL` (`https://paneloom.example.com`) for any deployment that people reach by another name. It is required with `AUTH_MODE=oidc` and optional in `token` mode. If the service is behind a reverse proxy, the proxy must pass the original `Host` (nginx: `proxy_set_header Host $host;`) or `PUBLIC_URL` must be the name the proxy sends.
- `/livez`, `/readyz` and `/startupz` answer whatever the `Host` is, because an orchestrator calls a pod by its IP. Keep them off the public network: the Kubernetes Ingress example lists only the paths of the app, so the probes are not routed ([operations.md](operations.md)).

## Sign-in and roles

`AUTH_MODE=oidc` signs people in through an OpenID Connect provider. The service runs the authorization code flow with PKCE itself (`/auth/login`, `/auth/callback`), checks the ID token (signature with the issuer's keys, `iss`, `aud`, `exp`, `nonce`; only RS256, ES256 and PS256) and sets a sealed cookie (`HttpOnly`, `SameSite=Lax`, `Secure` over https) that holds the person's role, display name and an expiry, never a token of the provider. The cookie is encrypted with a key derived from `SECRET_KEY`, so replicas need no shared session store. A request that changes state with a cookie must also send `x-paneloom-csrf` (the app does) and, when the browser sends `Origin`, it must be `PUBLIC_URL`. There is no way to end a session on the server before it expires (`SESSION_TTL`, 8 hours by default); remove the group at the provider and the person loses access at the next sign-in.

Tested providers: the sign-in is tested against an in-process test issuer and against one real provider, Keycloak 26.8.1 (the pinned image of the CI job `oidc-provider`, with the realm file in `packages/backend/test/fixtures/keycloak/`): the code flow with PKCE, the role mapping from the `groups` claim, the default role, a refused sign-in and logout. Other providers (Entra ID, Okta, Google, Auth0, Authentik and others) are not tested; they should work if they follow the standard, but nobody has checked.

Roles are global: `viewer` reads dashboards (and their conversation) and runs widgets; `editor` also generates, edits, sends messages to the assistant, saves, reverts and deletes dashboards; `admin` also connects and deletes sources, uploads CSV, changes settings, reads the audit log and manages API tokens. The role comes from a claim of the ID token (`OIDC_ROLE_CLAIM`, `OIDC_ROLE_MAP`, `OIDC_DEFAULT_ROLE`). Everyone who can sign in sees every dashboard; there is no per-dashboard sharing.

API tokens are for scripts and other services (both modes): an admin creates one with a name, a role and an optional expiry (`POST /api/v1/tokens`), the value is shown once, only its SHA-256 is stored, and revoking takes effect at once. A token that creates a token cannot give it a higher role or a later expiry than its own, and without an expiry in the request the new token expires with it; revoking a token does not revoke the tokens it created, so after a leak revoke it and review the list (`createdBy`). The form defaults to 90 days so credentials are rotated; choose Never only for a token that cannot be rotated. A bearer JWT from the same issuer also works on the API in `oidc` mode. The audit log names who acted (`actor`). The static `AUTH_TOKEN` stays an admin credential if set; unset it in `oidc` mode to switch it off.
- Failed sign-ins are limited per client address (10 a minute by default) and requests per actor; see `docs/operations.md`. Behind a proxy set `TRUST_PROXY`.
- The audit log (`GET /api/v1/runs`) holds request text and executed SQL, never sample values, rows or model output. Deleting a source writes entries of kind `delete` (admin only, like the log): one for the source ("Deleted source <name> with N dashboards") and one per deleted dashboard ("Deleted dashboard <title>"), with the actor. Titles are the person's own words, as the request text already is; no row or sample value is recorded. The deletion needs the `admin` role: an `editor` can delete dashboards but not a source, so a cascade never removes what an admin owns.
- Secrets can be passed as files (`NAME_FILE`) for Kubernetes and ECS. Never put them in an image.

## A hostile CSV

The CSV upload (admin only; in `token` mode that is anyone with the shared token) is bounded in memory and time, so one file cannot take the service down. The limits are 50 MiB, 1,000,000 rows, 200 columns, 65,536 bytes per cell and 30,000,000 cells (rows times columns: a short row counts as a full row, so a wide header cannot multiply a small file). A cell is checked while it is read, so an oversized or unterminated quoted cell is refused before it is built. The file is held once and parsed without holding its rows; the event loop gets a turn every few thousand records. One upload runs at a time per replica; another answers `429 csv_busy`. A 50 MiB file needs about 200 MiB of memory at its peak (measured in a container limited to 256 MiB), which is what the 256Mi limit of `deploy/k8s/deployment.yaml` allows; do not lower it below that where uploads are on. Formulas are not run and no cell reaches SQL text (see `docs/threat-model.md`).

## The app

The backend serves the app with a strict Content Security Policy (no inline script or style, only its own origin), `X-Frame-Options: DENY`, `nosniff` and no referrer. The app makes requests to `/api/v1` only. Text from the model and from your data is rendered as text, never as HTML.

## What is not here yet

In `token` mode one shared token and no roles; no TLS in the service itself, no published signed image. Run it on a trusted network or behind a proxy that adds these. They are listed in [release-checklist.md](release-checklist.md).

## Reporting a vulnerability

Do not open a public issue. Follow [../SECURITY.md](../SECURITY.md).
