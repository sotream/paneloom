## Why

Security audit finding L1 (low): "Token actors can mint admin tokens that never expire; children outlive their parent." A leaked admin API token that expires in 30 days can mint an admin token with no expiry, which keeps working after the leaked token is revoked or expires.

Owner decision of 2026-11-17, relayed by the lead: a token cannot mint a token with a role higher than its own, and the new token's expiry is capped to its parent's (a token that expires in 30 days cannot mint one that never expires or expires later; a parent with no expiry imposes no cap).

## What Changes

- `POST /api/v1/tokens` by a bearer API token: the new token's expiry is at most the parent's. Too long is `400 expires_after_parent` with `maxExpiresAt`. `expiresInDays` omitted defaults to the parent's own expiry instead of "never".
- Role ceiling stays (`403`), now with the code `forbidden_role` and a plain message (it was `forbidden`). It is only reachable for a non-admin, who is stopped earlier by the route's role check, so no new behaviour.
- Sessions, OIDC bearer JWTs and the static `AUTH_TOKEN` have no parent and are not capped; the static token is an admin credential with no expiry.
- The Access form shows the server's refusal in plain words. No other UI change.

## Capabilities

### Modified Capabilities

- `api-tokens`: "Token lifecycle" gains the minting limits.

## Impact

`packages/backend` (`api/tokens.ts`, the actor carries the token's `expiresAt`), `packages/frontend/src/screens/Access.tsx` (one message), `docs/api.md`, `docs/security.md`, `CHANGELOG.md`, an integration test.

## Out of scope

- Revoking children with the parent (lineage). `created_by` is recorded but no `parent_id` exists; it needs a column and a migration. Revoke a leaked parent and review `GET /tokens` (`createdBy`).
- Forbidding tokens from minting tokens at all (the alternative named in the audit): rejected by the owner's decision.
