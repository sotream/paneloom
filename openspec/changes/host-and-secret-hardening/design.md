## Decisions

1. **Status 421, not 403.** `421 Misdirected Request` says the request reached a server that is not meant to answer for this name, which is exactly a rebound or forged `Host`. It is not an authorization failure, so it carries no `WWW-Authenticate` and tells a caller nothing about credentials. The body is `{ "error": "misdirected_request" }`. Because the check runs in the first `onRequest` hook, after the trace and request-id headers are set, the answer carries the usual headers and is logged like any request.

2. **What "allowed" means.** The allowlist is `{ host of PUBLIC_URL } plus loopback`. The host of `PUBLIC_URL` is `new URL(PUBLIC_URL).host`, so a default port is omitted and a non-default port is part of the match (`10.0.0.5:8080` matches only with the port). Loopback is `localhost`, `127.0.0.1`, `[::1]` on any port, matched on the name only, case-insensitively. A browser cannot make a rebound domain send `Host: localhost`, so keeping loopback allowed when `PUBLIC_URL` is set costs nothing and keeps `kubectl port-forward`, the in-container `healthcheck` command and local debugging working. No `ALLOWED_HOSTS` list: one public origin is what the product has; add a list only when a deployment needs several names.

3. **Unset `PUBLIC_URL` is loopback only.** This is the Compose quick start (published on `127.0.0.1:8080`) and a local run. Any other deployment sets `PUBLIC_URL`. It is a breaking change for `token`-mode deployments behind a proxy; the changelog says so. The alternative (allow everything when unset) would leave the finding open for the very case the audit measured.

4. **Probes are exempt.** `/livez`, `/readyz`, `/startupz` answer whatever the `Host` is, because kubelet, an ECS load balancer or a Compose health check calls them by IP or service name. They return no data beyond `status`. The exemption is by path only; the Ingress is what keeps them away from the public (decision 7).

5. **`PUBLIC_URL` in `token` mode.** It was rejected there ("only valid with AUTH_MODE=oidc"). It is now optional in `token` mode and means the same thing: the origin people use. In `token` mode `http://` is accepted for any host (the operator already chose plain HTTP by not putting TLS in front; the service speaks HTTP anyway), in `oidc` mode the existing rule (https, or http on loopback) stays because a session cookie depends on it. `Config.publicUrl` is the origin in both modes.

6. **Weak secrets.** Rules a person can state in one sentence and that never reject a value from `openssl rand -hex 32`:
   - `AUTH_TOKEN`: contains one of the placeholder markers `dev-only`, `not-a-real`, `replace-me`, `changeme`, `change-me`, `your-token`, `your-secret` (case-insensitive), or has fewer than 8 distinct characters. The markers are the values the repository itself shipped (`paneloom-dev-only-token`, `example-not-a-real-token-replace-me`). The existing length rule (16 to 256 printable ASCII) stays.
   - `SECRET_KEY`: the decoded 32 bytes have fewer than 8 distinct values. The all-zero key and any repeated byte or short pattern fail; a random key has about 30 distinct bytes, so the false-positive chance is negligible. The test and fixture key `0123456789abcdef` repeated four times has 8 distinct bytes and passes: the encrypted upgrade fixtures depend on it. It is a test value, not a documented default.
   - The message is `NAME: refused, <reason>; generate one with: openssl rand -hex 32 (value not shown)`. The value is never printed.
   - Only `serve` reads these two variables, so only `serve` refuses; `migrate` is unchanged.

7. **Ingress by listing, not by blocking.** The Service has one port, and the app serves exactly `/`, `/index.html`, `/favicon.svg`, `/assets/*`, `/api/*`, `/auth/*` and the probes. The standard Ingress API has no deny rule, so the example lists the first group and leaves the probes out; an Ingress controller answers an unlisted path itself (404). This is portable across controllers (no annotation), valid for `kubeconform -strict`, and keeps the rule "list what you serve". The cost: a new top-level route in the app needs a line in the Ingress; a test pins the list and checks that no rule can match a probe path.

8. **Compose: `${VAR:?}` and `deploy/.env`.** With `:?` Compose fails with a message when the variable is unset or empty, so there is no default to leave in place. The quick start writes both values to `deploy/.env` (ignored by git, mode 0600 by `umask 077`) only if the file does not exist, so a second run never replaces the key that encrypts stored credentials. Compose reads `deploy/.env` because the project directory is the directory of the compose file. `docker compose config -q` also needs the variables; CI sets throwaway values for that step only.

9. **No change to `/readyz` itself.** The service-side cache stays out of scope (see the proposal).

## Risks

- A `token`-mode deployment that is reached under a name other than loopback and has no `PUBLIC_URL` answers `421` after the upgrade. It is visible at once (every request fails with a body that names the cause) and the fix is one variable.
- A reverse proxy that rewrites `Host` to the upstream's name breaks the check. The proxy must pass the original `Host` (nginx `proxy_set_header Host $host`; most controllers do by default) or `PUBLIC_URL` must name the name the proxy sends. `docs/security.md` says so.
- The distinct-value rules do not stop a patterned token that happens to use 8 characters. They are a guard against the known placeholders, not a strength meter.
