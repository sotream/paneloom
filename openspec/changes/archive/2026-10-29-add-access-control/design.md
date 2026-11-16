## Context

The API checks one bearer token before routing (`packages/backend/src/api/index.ts`). The browser app keeps the token in `sessionStorage` and sends it as a bearer header. The page is served with `connect-src 'self'`, so the browser cannot talk to an identity provider itself. The service is stateless and runs as any number of replicas.

## Goals / Non-Goals

**Goals:** a team can sign in with its identity provider, machines can use revocable tokens, a viewer cannot connect a source, every audit entry names who acted, and `token` mode keeps working untouched.

**Non-Goals:** see `proposal.md`, "Out of scope".

## Decisions

1. **Actor on every request.** The auth hook resolves a request to an actor `{ id, kind, role, label }` where `kind` is `static`, `token` or `user`, or answers `401` with the existing body. Routes read the actor; no route reads a credential. The `static` actor id is `static`, a token actor's id is the token id, a user's id is the issuer plus `sub` hashed (never the email).
2. **No new dependency.** JWT validation (RS256, ES256, PS256 only; `none` and HMAC are refused) uses `node:crypto` and the JWKS the issuer publishes, fetched through discovery, cached, refreshed on an unknown `kid` at most once a minute. The code flow is three requests. A library would be larger than the code it saves and widens the supply chain. If review finds an edge the hand-written validator cannot meet, a pinned library replaces it behind the same function.
3. **Server-side code flow with PKCE, stateless session.** `GET /auth/login` redirects to the issuer with `state`, `nonce` and a PKCE challenge, all kept in a short-lived encrypted cookie. `GET /auth/callback` exchanges the code, validates the ID token (`iss`, `aud`, `exp`, `nonce`, signature), maps the role, and sets the session cookie `paneloom_session`: `HttpOnly`, `Secure` (unless the public URL is `http://localhost`), `SameSite=Lax`, `Path=/`, AES-256-GCM sealed with a key derived from `SECRET_KEY` by HKDF, holding `{ sub hash, label, role, exp }`. No IdP token is stored. Replicas share nothing. Logout clears the cookie; there is no server-side revocation before expiry (default 8 hours), which the documentation says.
4. **Cookies need CSRF protection.** A request authenticated by cookie that changes state (`POST`, `PUT`, `DELETE`) must carry the header `x-paneloom-csrf` equal to a value derived from the session (HMAC), which the app reads from `GET /api/v1/session`. Bearer requests are not subject to it. `Origin`, when present, must match `PUBLIC_URL` on cookie requests.
5. **Roles are three and global.** `viewer`: read dashboards, sources (without the connection URL, as today), settings, and run widgets. `editor`: viewer plus generate, edit, create, save, revert and delete dashboards. `admin`: editor plus connect and delete sources, upload CSV, change settings, read the audit log, manage API tokens. Role comes from an OIDC claim (`OIDC_ROLE_CLAIM`, default `groups`) through a mapping (`OIDC_ROLE_MAP`, `viewer=eng,editor=analytics,admin=platform`); no match gives `OIDC_DEFAULT_ROLE` (default `viewer`, `none` refuses sign-in).
6. **API tokens: hash only.** A token is `pnl_` plus 32 random bytes in base64url. Only its SHA-256 is stored (the token has 256 bits of entropy, so a fast hash is correct and lookup is by hash). The plaintext is returned once at creation. A token has `id`, `name`, `role`, `createdBy`, `createdAt`, `expiresAt?`, `lastUsedAt` (updated at most once a minute), `revokedAt?`. Tokens never exceed the creator's role.
7. **`oidc` mode and the static token.** In `oidc` mode `AUTH_TOKEN` is optional; when set it still works as an `admin` break-glass credential and the startup log says so. When unset, only OIDC sessions, OIDC bearer JWTs and API tokens work. In `token` mode OIDC variables are rejected at start if set, so a half configuration fails fast.
8. **Fail fast on configuration.** `oidc` mode requires `OIDC_ISSUER` (an `https://` URL, or `http://` only for a loopback host), `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (or `_FILE`, optional for public clients), and `PUBLIC_URL`. Discovery is fetched at start; failing it is a start error, not a runtime surprise. Redirects are not followed when talking to the issuer.
9. **Audit.** Entries gain `actor: { id, kind, label }`. `label` is the display name or token name, never an email address unless the issuer's only name is one, in which case it is truncated at the `@`. Existing entries read `actor: null`.
10. **The app.** `GET /api/v1/session` returns `{ ok, version, actor: { kind, role, label }, csrf? }`. In `oidc` mode the sign-in screen shows one button; in `token` mode it is unchanged. Controls the role cannot use are hidden, and a `403` shows a fixed sentence.

## Risks / Trade-offs

- A hand-written JWT validator is security code. Mitigation: a corpus of malformed and forged tokens (`alg: none`, HS256 with the public key, wrong `aud`, expired, future `nbf`, unknown `kid`, wrong `iss`) in the tests, and a documented path to swap in a library.
- No server-side session revocation: a removed person keeps access until the cookie expires. Short default lifetime (`SESSION_TTL`, default 8h), and removing the role in the IdP applies at next sign-in. API tokens are revocable at once.
- Cookie authentication adds the CSRF surface that bearer tokens did not have; decision 4 is the control and has tests.
- Real IdP interop is not exercised in CI. The tests run against an in-process fake issuer (discovery, JWKS, token endpoint) that signs with generated keys; the guide names the providers tried by hand, honestly, as none until someone does.

## Open questions

Each has a default; it changes on the owner's word.

1. Cookie sessions through the server (decision 3) or bearer JWT validation only, leaving browser sign-in to a proxy such as oauth2-proxy? Answer: server-side flow (OIDC is first-class per spec section 11).
2. Hand-written JWT validation or a pinned library (`jose`)? Answer: hand-written (decision 2), swappable.
3. Role names and the three-level model. Answer: `viewer`, `editor`, `admin`.
