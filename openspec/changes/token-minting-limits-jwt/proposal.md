## Why

Security audit finding L1, re-check by the reviewer (relayed by the lead): "L1 is PARTLY closed. A bearer OIDC JWT gets actor kind `user`, so `tokens.ts` applies no cap: a stolen or short-lived admin JWT can mint a never-expiring admin token."

`token-minting-limits` capped only actors of kind `token`. The bearer JWT path is the same hole: a JWT that expires in minutes can mint a token that never expires.

## What Changes

- `actorOfJwt` sets `expiresAt` from the JWT `exp` claim. `POST /api/v1/tokens` caps the new token's expiry whenever the actor has an `expiresAt` (bearer API token or bearer JWT), instead of only for `kind === "token"`.
- Too long is `400 expires_after_parent` with `maxExpiresAt`; `expiresInDays` omitted gives the JWT's own expiry.
- Deliberate, not capped: a cookie session and the static `AUTH_TOKEN`. They are the intended way to mint machine tokens (the Access page uses a session). The session actor carries no expiry (its cookie `exp` is checked at sign-in and not copied into the actor), so it stays uncapped.
- The verifier (`verifyJwt`) already requires a numeric `exp` (a JWT without one is `401`), so a verified JWT always has one; there is no "JWT without exp" case.

## Capabilities

### Modified Capabilities

- `api-tokens`: "Minting limits" covers bearer JWTs.

## Impact

`packages/backend` (`auth/oidc.ts`, `api/tokens.ts`, a comment in `auth/roles.ts`), `docs/api.md`, `docs/security.md`, `CHANGELOG.md`, an integration test.

## Out of scope

Revoking children with the parent (unchanged from `token-minting-limits`).
