## Context

Code read for each finding (current behaviour on `main`):

- L1: `packages/backend/src/api/connection.ts` `validHost` checks only the spelling. `packages/backend/src/notify/address.ts` has `classify()`, `parseCidr`, `within`, `METADATA` and `parseNetworks`, used by webhooks. Data sources have no address policy.
- L3: `packages/backend/src/api/sources.ts` (line 425) copies `egress.target` into the settings answer; `packages/model/src/ollama.ts:19` builds `host:port`. `GET /settings` is a `viewer` route (`roles`).
- L4: `packages/backend/src/api/index.ts` (the `onRequest` hook) keys failures by `clientAddress(socket, x-forwarded-for, limits.trust)`; `limits/address.ts` ignores `x-forwarded-for` from an untrusted peer.
- L5: `packages/backend/src/api/tokens.ts:34`; `expiresInDays` absent gives the parent's expiry or `null`. The main spec `api-tokens` says "The API default is no expiry".
- L8: `packages/backend/src/lifecycle.ts:127` listens on `config.host`; there is no METRICS variable besides `METRICS_PORT` and `deploy/` does not set it.
- L9: `packages/backend/src/auth/oidc.ts:10` `SESSION_COOKIE = "paneloom_session"`, read in `auth/index.ts` and `oidc.ts` (sign-out), written with `cookie()` from `auth/seal.ts` (`Path=/`, no `Domain`). The login cookie has `Path=/auth`. Sessions are rows of `sessions` (`security-before-public`).

## Decisions

### L1. Host policy for data sources

**Decision.** Refuse, before any connection, a host whose literal address, or every address it resolves to (`dns.lookup` with `all: true`), falls in a class that is never a database: the metadata addresses of `notify/address.ts` (`169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`), `169.254.0.0/16`, `fe80::/10`, `0.0.0.0/8`, `::`, multicast (`224.0.0.0/4`, `ff00::/8`) and `240.0.0.0/4`. Any one such address in the answer refuses the host. Loopback, private (RFC 1918, `fc00::/7`), CGNAT (`100.64.0.0/10`, used by Tailscale) and public addresses stay allowed. The answer is `422` `{ "error": "source_host_blocked", "message": "This host cannot be used as a source." }`, one fixed message and no reason, so it tells nothing about the host. `SOURCE_ALLOWED_NETWORKS` (comma list of CIDRs or addresses, unset = no narrowing) turns the policy into an allow list: when set, every resolved address must lie in one entry. An entry that holds a metadata address is a configuration error. The check runs at register, test and any route that changes the connection of an existing source, and again each time the source's pool is created.

**Why.** Data sources are normally on private networks, so `classify()`'s `private` and `loopback` results must stay allowed (the compose quick start uses `postgres`). The metadata addresses and link-local are the real SSRF prizes. The check reuses `parseAddress`, `within`, `METADATA` and `parseCidr`; it adds one small function, not a second classifier. The fixed refusal keeps the port-scan oracle closed for the refused set; for the allowed set the existing whitelisted `reason` stays and `RATE_LIMIT_SOURCE_TEST` bounds it.

**Rejected.** (a) Reuse `classify()` as is: it marks CGNAT, `192.0.0.0/24`, documentation ranges and transition ranges `blocked`, which would refuse legitimate Tailscale or lab hosts. (b) Refuse private and loopback by default with an opt-in like `WEBHOOK_ALLOWED_NETWORKS`: breaks the Compose quick start and most installs; the flip side is the narrow list above. (c) Pin the connection to the vetted address like webhooks do: the PostgreSQL and MySQL drivers connect by name and need the name for TLS verification; a rebinding between check and connect stays possible. Recorded as the known ceiling: `SOURCE_ALLOWED_NETWORKS` plus network policy at the database side is the answer for it. A lookup that fails or times out (5 seconds) also passes the check when `SOURCE_ALLOWED_NETWORKS` is unset, since the connection then fails on its own; when it is set, no resolved address is a refusal (`source_host_blocked`). (d) A reason such as `host_blocked` in `source_unreachable`: it would join the whitelist an attacker already probes.

### L3. The model target

**Decision.** `model.target` is present for an `admin` only, in `GET` and `PUT /settings`. For `viewer` and `editor` the key is absent; `location` (`local` or `remote`) and `provider` stay for everyone.

**Why.** `PUT /settings` is admin only, so only an admin ever needs to read the place a consent dialog names. The key is removed, not replaced by `local`/`remote`, because `location` already says that. The screen for a non-admin reads "<model> through <provider>, on this server" or "a remote service" without "at <target>".

**Rejected.** Returning `local`/`remote` in `target`: a second copy of `location`, and a client that prints `target` would show a wrong place. Hiding `provider` too: it is public product text.

### L4. Warning for throttling behind a proxy

**Decision.** At the first request of the process whose socket address `classify()` calls `private` or `loopback`, that carries an `x-forwarded-for` header, while `TRUST_PROXY` is empty and `RATE_LIMIT_AUTH_FAILURES` is not `0`, log once at `warn` the fixed line `TRUST_PROXY is empty but requests arrive through a proxy: failed sign-ins are counted for the proxy address, so one client can lock out everyone. Set TRUST_PROXY to your proxy networks.` No address, no header value in the line or in a field.

**Why.** At startup nothing says whether a proxy exists. A private peer that sends `x-forwarded-for` is the proof, and kubelet probes and a direct private client send none, so there is no false warning for them. The issue's `PUBLIC_URL` https condition is dropped: it misses a `token`-mode deploy (no `PUBLIC_URL`), which has the same lockout.

**Rejected.** A startup-only warning with the issue's three conditions: warns on every Compose install that has https at the proxy and `TRUST_PROXY` correctly unset on a directly exposed port, and cannot see the proxy. Refusing to start: a proxy-less private client is valid. Auto-trusting a private peer: any private host could then spoof the address.

### L5. Tokens expire by default

**Decision.** `POST /api/v1/tokens`: `expiresInDays` absent means 90 days. `neverExpires: true` is the explicit "never" (`expiresAt: null`); it with `expiresInDays` is `400`. `neverExpires` other than `true` (including `false`) is `400`. `expiresInDays: null` stays `400`. With a parent that expires, an omitted `expiresInDays` gives the earlier of 90 days and the parent's expiry; `neverExpires: true` under a parent with an expiry is `400` `expires_after_parent`. The route is admin only already. Existing tokens are not touched (no migration): each keeps its stored `expires_at`, including `null`. The static `AUTH_TOKEN` stays non-expiring and has no rotation; `docs/security.md` says so and tells the operator to rotate it by changing the variable and restarting.

**Why.** A named boolean cannot be produced by mistake, while `null` is what a serializer writes for an unset variable and would mint an immortal admin token silently. The default is the form's own (90 days), so the UI and API agree. The cap rule keeps "no child outlives its parent".

**Rejected.** `expiresInDays: null` as "never" (accident-prone, and it is the value `400` today). A deployment switch `TOKENS_REQUIRE_EXPIRY`: more surface than a default. A maximum of 365 for everyone: the issue asks for a default, not a ban. Expiring the static token: no rotation exists to replace it.

### L8. The metrics port

**Decision.** New `METRICS_HOST` (an IP address). Default: the value of `HOST`, so the Kubernetes and ECS scrapes by pod IP and the Compose network keep working. When the metrics listener binds an address that is not loopback (`127.0.0.0/8`, `::1`), start-up logs once at `warn` `metrics listener is not on loopback; keep METRICS_PORT inside your network` (no address in the line). `127.0.0.1` is documented for single-host installs.

**Why.** The image sets `HOST=0.0.0.0` and Prometheus scrapes over the network; a loopback default silently stops every scrape of a shipped deploy. The data are fixed labels and counters, so a warning plus the means to narrow is proportionate.

**Rejected.** Default `127.0.0.1`: breaks the shipped monitoring (`deploy/monitoring`). A warning only, no variable: leaves the operator no way to narrow it apart from the firewall.

### L9. `__Host-` session cookie

**Decision.** Under an `https` `PUBLIC_URL` the session cookie is `__Host-paneloom_session` (`Secure`, `Path=/`, no `Domain`, as now). Under `http` it stays `paneloom_session`. The reader accepts only the name of the current mode: under https an unprefixed `paneloom_session` is never read, so a sibling subdomain cannot plant one. Sign-out clears the cookie of the current mode. The sealed content, the `sessions` table and the CSRF header (`x-paneloom-csrf`, a header, no cookie) are unchanged. The login cookie (`Path=/auth`) cannot carry `__Host-` (it requires `Path=/`); it gets `__Secure-` under https (`__Secure-paneloom_login`, still `Path=/auth`), and keeps its name under http.

**Why.** The prefix makes the browser refuse a cookie that was set by a sibling or over http. After the upgrade the browser still holds only the old name, which is ignored: one sign-in, whose new row is created as usual; the old `sessions` rows expire within `SESSION_TTL` (at most one day) and need no cleanup. An in-flight login at upgrade time fails once with `oidc_failed` and works on retry.

**Rejected.** Accepting both names for a while: it keeps the planted-cookie hole open. Renaming on http too: `__Host-` requires `Secure`, and the service sets no `Secure` flag on plain http (a local run), so the name would be refused there. Leaving the login cookie alone: harmless but a half-done hardening.

## Risks

- L1 does not stop DNS rebinding between check and connect; see Rejected (c).
- L5 breaks a script that relied on "omitted means never"; CHANGELOG and `docs/upgrade.md` say it.
- L9 signs everyone out once; same text.
