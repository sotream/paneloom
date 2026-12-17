## Why

Issue #534: sign-in is done, but signing out of Paneloom leaves the person signed in at the identity provider (no relying-party logout). Some teams want one sign-out to end both. It stays an opt-in, because it needs the provider to know our post-logout address and because many installs share a provider session with other apps.

## What changes

1. **A stored admin setting `rpLogout`**, `false` by default (also after an upgrade). Only an admin can change it.
2. **Discovery reads `end_session_endpoint`** (optional). A missing or unusable value means the provider cannot do it.
3. **Sign-out at the provider.** When `rpLogout` is on and the provider has an endpoint, `POST /auth/logout` still clears the session cookie, and answers with the provider's address (the endpoint with `id_token_hint`, `post_logout_redirect_uri` = `PUBLIC_URL/`, and `client_id`) so the app goes there. The provider sends the person back to the sign-in page.
4. **No endpoint, local sign-out only.** The setting stays visible with a note saying so.
5. **A switch in Settings -> General**, shown to an admin in `oidc` mode only, with that note.
6. **`id_token_hint` needs the ID token.** The session cookie holds none today. When `rpLogout` is on at sign-in, the ID token is sealed into the session (see design, Open questions).

Password, local and token sign-in are unchanged: they have no provider session, so nothing is sent anywhere.

## Capabilities

### Added Capabilities

None.

### Modified Capabilities

- `oidc-login`: added requirement "Sign-out at the provider".
- `sources-api`: added requirement "The sign-out setting" (extends "Settings").
- `settings-screen`: added requirement "The sign-out switch".

## Impact

- **Backend:** `auth/oidc.ts` (discovery, session, logout), `api/store.ts` and `api/context.ts` (the setting), a migration adding `settings.rp_logout`, the settings routes, the audit entry.
- **Frontend:** `api.ts` (sign-out follows the returned address), `screens/Settings` General tab.
- **Docs:** `docs/api.md`, `docs/security.md` (the sentence "no RP-initiated logout"), `docs/ui.md`, `CHANGELOG.md`; the provider must list `PUBLIC_URL/` as an allowed post-logout redirect.
- **Not changed:** the cookie flags, CSRF rule, token mode, scheduled jobs, any provider other than the one configured.
