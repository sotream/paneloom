Implementation starts only after the owner approves this change. One commit per group, no AI attribution, no real credential. Node: `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`. A separate tester agent writes group 4 from the specs.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks and deltas, approved by the owner (the open questions answered)

## 2. Backend

- [x] 2.1 Migration `settings.rp_logout boolean not null default false`; `SettingsRow`, `getSettings` and the settings routes carry `rpLogout` (admin only, oidc mode) and `rpLogoutAvailable`; `PUT` validates the type (`400 invalid_request`) and writes the audit entry.
- [x] 2.2 `auth/oidc.ts`: `discover` reads the optional `end_session_endpoint`. The callback seals `idToken` into the session when the setting is on and the endpoint exists and the cookie stays under the size cap. The logout route reads the setting and answers `200 { endSession }` or as today.
- [x] 2.3 Implementer tests with a fake issuer: on with endpoint, on without endpoint, off, session without a token, refused CSRF unchanged.

## 3. Frontend and docs

- [x] 3.1 `api.ts` sign-out: when the answer holds `endSession`, `window.location.assign` to it, else load `/`. Token mode unchanged.
- [x] 3.2 Settings -> General: the row with a switch and the note; `docs/api.md`, `docs/security.md`, `docs/ui.md`, `CHANGELOG.md`.

## 4. Black-box tests (tester)

- [x] 4.1 Default off and admin only; the address and its parameters; no endpoint; password, local and token sign-in unchanged; the ID token never in a response, header or log.
