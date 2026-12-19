## Why

The pre-public security audit left six LOW findings, each a small hardening: #1166 (L1), #1167 (L3), #1168 (L4), #1169 (L5), #1172 (L8), #1173 (L9). They are done together after the repository goes public. None changes a role, a route or a table. Read first: `docs/spec.md`, `docs/security.md`, `openspec/specs/sources-api`, `api-tokens`, `rate-limits`, `metrics`, `oidc-login`, `webhook-channel`.

This change is **spec only**. Nothing is built from it until the owner approves it.

## What changes

1. **L1, hosts of data sources.** `POST /api/v1/sources/test`, `POST /api/v1/sources` (and the URL change of an existing source, if the route takes one) refuse a host that is or resolves to a metadata address, link-local, unspecified or multicast address, with `422` `source_host_blocked` and no connection made. Loopback, private and public hosts stay allowed. A new opt-in `SOURCE_ALLOWED_NETWORKS` narrows the allowed addresses to a list of CIDRs.
2. **L3, model target.** `GET` and `PUT /api/v1/settings` leave `model.target` out for `viewer` and `editor`; an `admin` gets it as today. The settings screen words the intro and the consent dialog without it.
3. **L4, proxy warning.** One `warn` log line per process the first time a request arrives from a private or loopback socket address with an `x-forwarded-for` header while `TRUST_PROXY` is empty and the failed-login limit is on.
4. **L5, token expiry.** `POST /api/v1/tokens` without `expiresInDays` creates a 90-day token. A token that never expires needs `neverExpires: true`. The Access tokens form sends it for "No expiration". Existing tokens keep their expiry. The static `AUTH_TOKEN` is documented as non-expiring, no code.
5. **L8, metrics port.** A new `METRICS_HOST` (default: the value of `HOST`, so scrapes keep working) and a startup warning when the metrics listener binds a non-loopback address.
6. **L9, `__Host-` cookie.** Under an `https` `PUBLIC_URL` the session cookie is named `__Host-paneloom_session`; on plain http it stays `paneloom_session`. Everyone signs in once after the upgrade.

## Capabilities

- Added requirements: `sources-api` (host vetting), `settings-screen` (no target), `rate-limits` (proxy warning), `metrics` (bind warning), `oidc-login` (cookie name), `runtime-configuration` (two variables).
- Modified requirements: `api-tokens` (the API default, renamed; the form; minting).

## Breaking-ish

L5 (default expiry on the API; a script that relied on "omitted means never" now gets 90 days) and L9 (one re-login). Both go in `CHANGELOG.md` and `docs/upgrade.md`.
