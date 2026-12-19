## 1. Implementer tasks

One commit per finding. Do not edit `tester-*` files. Run `pnpm -r typecheck` (vitest does not typecheck). Update every test that pins an old value (settings body, cookie name, token default, `docs/configuration.md` rows).

### 1.1 L1 host policy (#1166)

- [x] 1.1.1 `packages/backend/src/notify/address.ts`: export one function `sourceHostRefused(address)` built from `parseAddress`, `within`, `METADATA` (the never-allowed list of the design). Do not change `classify()`.
- [x] 1.1.2 `packages/backend/src/api/connection.ts` or the shared route code: resolve with `dns.lookup(host, { all: true })`, refuse on any bad address, answer `422` `source_host_blocked` (fixed message); apply `SOURCE_ALLOWED_NETWORKS`. Call it from `POST /sources`, `POST /sources/test`, the connection-changing route(s) and pool creation. No host in logs.
- [x] 1.1.3 `packages/backend/src/config.ts`: parse `SOURCE_ALLOWED_NETWORKS` with `parseCidr`; reject a metadata entry.
- [x] 1.1.4 `openapi.ts` (code `source_host_blocked`), `docs/configuration.md`, `docs/data-sources.md`, `docs/security.md` (new policy, rebinding ceiling).

### 1.2 L3 target (#1167)

- [x] 1.2.1 `packages/backend/src/api/sources.ts` (settings answer, around line 409): drop `target` unless the actor is `admin`; `openapi.ts` summary.
- [x] 1.2.2 Frontend: the settings screen intro for an absent `target` (`settings-screen`), `types.ts` makes `target` optional.

### 1.3 L4 proxy warning (#1168)

- [x] 1.3.1 `packages/backend/src/api/index.ts` `onRequest`: a once-per-process flag; condition from the delta; use `classify()` for private or loopback. Fixed line, no address.
- [x] 1.3.2 `docs/security.md` line 73 and `docs/operations.md`: the warning and what to set.

### 1.4 L5 token expiry (#1169)

- [x] 1.4.1 `packages/backend/src/api/tokens.ts`: allow key `neverExpires`; rules of the delta; default 90 days; cap by parent.
- [x] 1.4.2 Frontend `Access.tsx`/`api.ts`/`types.ts`: "No expiration" sends `neverExpires: true`.
- [x] 1.4.3 `docs/api.md`, `openapi.ts`, `docs/security.md` (static `AUTH_TOKEN` never expires, rotate by changing the variable and restarting).

### 1.5 L8 metrics host (#1172)

- [ ] 1.5.1 `config.ts`: `metricsHost` from `METRICS_HOST` (IP, default `host`). `lifecycle.ts:127` listens on it; log the warning when it is not loopback.
- [ ] 1.5.2 `docs/configuration.md`, `docs/operations.md`, `docs/go-live.md` (the hardening row).

### 1.6 L9 cookie names (#1173)

- [ ] 1.6.1 `auth/oidc.ts`: names by `secure()`; reader (`auth/index.ts`, sign-out) uses the same helper and only that name; login cookie `__Secure-` under https.
- [ ] 1.6.2 Update the tests that set the session cookie by hand under https (`test/auth.test.ts`, `test/rp-logout.integration.test.ts`, `test/oidc-provider.integration.test.ts`; search for `paneloom_session`).

### 1.7 CHANGELOG and docs

- [ ] 1.7.1 `CHANGELOG.md` (Unreleased, "Security hardening"): **Changed** L5 (omitted `expiresInDays` is 90 days now; use `neverExpires: true`) and L9 (everyone signs in once; the cookie is `__Host-paneloom_session` under https). **Added** `SOURCE_ALLOWED_NETWORKS`, `METRICS_HOST`, `source_host_blocked`. `docs/upgrade.md` the same two items.
- [ ] 1.7.2 At archive, apply the "replaces" sentences to the main specs (`sources-api` "Settings", `api-tokens` "Token lifecycle" and "Minting limits", `oidc-login` "Cookie flags" and sign-out, `settings-screen` intro).

## 2. Black-box tester tasks

Written from the delta specs only, as new files `packages/backend/test/tester-security-hardening-*.test.ts`; no source reading. Stop every service started, bind 127.0.0.1, check `ps` for orphan `cli.js serve`.

- [ ] 2.1 L1: test and register refused for metadata, link-local, a name resolving to one (use `localhost` aliases only if the fixture can; else literals); private and loopback allowed; `SOURCE_ALLOWED_NETWORKS` narrowing and its two bad entries; identical refusal bodies.
- [ ] 2.2 L3: viewer, editor, admin on `GET` and `PUT /settings`; no `ollama:11434` text for non-admin; frontend intro text for a viewer.
- [ ] 2.3 L4: one warning for two proxied requests, none without the header, with `TRUST_PROXY` set, or with the limit `0`; no address in the line.
- [ ] 2.4 L5: default 90 days, `neverExpires` accepted and refused shapes, parent cap scenarios, existing token keeps `null`, the form's request body.
- [ ] 2.5 L8: `METRICS_HOST` loopback vs default, the warning, the bad value.
- [ ] 2.6 L9: cookie names under https and http, the planted old name, sign-out clearing, login failure notice unchanged.
