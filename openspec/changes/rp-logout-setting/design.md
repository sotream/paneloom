## Context

Written on `main` from the code as it is. `auth/oidc.ts` `discover` reads `authorization_endpoint`, `token_endpoint` and `jwks_uri`; the callback reads the ID token, keeps only claims, and seals a session `{ uid, label, role, groups, exp, sid }`. `POST /auth/logout` (CSRF-guarded, see `oidc-login` "Sign-out is POST only") clears the cookie and answers `302 /`. `docs/security.md` says "no RP-initiated logout". Settings live in the single-row `settings` table (`getSettings`), changed by `PUT /api/v1/settings` for an admin only, and shown in Settings.

## Decisions

1. **The setting is a stored boolean `rpLogout`**, a new column `settings.rp_logout` default `false`, written like `qualitySignals`. Admin only (the existing rule of `PUT /api/v1/settings`). `GET` returns it, and `rpLogoutAvailable`, to an admin only; neither key exists in token mode.
2. **Availability is a property of discovery**, not of the setting. `end_session_endpoint` is optional: kept only if `endpointOk` (https, or http on loopback). Otherwise `rpLogoutAvailable` is `false`.
3. **Logout answer.** The setting is read at sign-out time. If `rpLogout` and the endpoint exist, `POST /auth/logout` clears the cookie and answers `200` `{ "endSession": "<url>" }` (not `302`), because a `fetch` cannot follow a redirect to another origin. Otherwise it answers as today. The app navigates to `endSession` when present, else to `/`. The CSRF rule and refusals are untouched.
4. **The address** is the endpoint plus `id_token_hint` (when the session has one), `client_id`, and `post_logout_redirect_uri=PUBLIC_URL/`. `/` is the sign-in page for a signed-out person. No `state`: nothing is checked on return.
5. **The ID token must be kept.** To send `id_token_hint` the session must hold the ID token, which `oidc-login` "Session cookie and CSRF" forbids. The new requirement states the one exception: sealed (AES-256-GCM, never readable by the browser or logged), kept only when `rpLogout` was on and the provider has the endpoint at sign-in. A session made earlier has none and falls back to `client_id` alone, which OIDC allows.
6. **Turning it on does not touch live sessions.** Turning it off takes effect at the next sign-out, because the setting is read then.
7. **Audit:** one `settings` entry "Sign out at the provider: on" or "...: off", as for the other switches.

## Not in this change

Back-channel or front-channel logout, ending a session on the server, a per-user choice, silent re-login after sign-out, and any change to token or local sign-in.

## Open questions

1. **Where does the ID token live?** Default: sealed inside the session cookie when the setting is on at sign-in (no store, replicas need no shared state). If the sealed cookie would pass 3 500 bytes, drop the token and use `client_id` only. Alternative: omit `id_token_hint` always, which some providers (Keycloak older versions) answer with a confirm page.
2. **Which sessions get the hint?** Default: only sessions created after the setting is turned on. Alternative: always seal the token, which makes every cookie 1 to 2 KB larger even when the feature is off.
3. **Where does the switch go?** Default: Settings -> General, admin in `oidc` mode only, because it is about signing in, not about data sent to the model. The designer may want a different place or text.
4. **Switch when unavailable?** Default: still changeable, with the note "Your provider does not support signing out there. Signing out ends the Paneloom session only." Alternative: disabled.
5. **`post_logout_redirect_uri`** is `PUBLIC_URL/` and must be registered at the provider. Default: documented only; no new variable.
