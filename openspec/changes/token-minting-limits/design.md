## Decisions

1. **Who may mint:** admin only, unchanged. A bearer API token can mint only if its role is `admin`.
2. **The parent is known** from the request actor: a bearer API token's actor carries its `expiresAt` (`null` for none). Session, OIDC JWT and static `AUTH_TOKEN` actors carry none, so no cap applies; the static token is an admin credential and never expires.
3. **Role:** `rank(new) > rank(actor)` stays `403 {"error":"forbidden"}`, exactly as the living "No escalation" scenario says (the lead's review: the case is practically unreachable, so no new code that would fork the contract).
4. **Expiry:** if the parent has an `expiresAt`, the child's expiry (the requested days, or when omitted the parent's own `expiresAt`) must not be later. Later is `400 expires_after_parent` with `maxExpiresAt` (ISO). A parent with no expiry imposes no cap. Days are whole days from now, so asking for the days left of a parent that has, say, 29.9 days left is refused; leaving the field out gives exactly the parent's expiry.
5. **Frontend:** unchanged apart from a message for `expires_after_parent`. The page signs in with a session or the static token, which are never capped; a capped parent is only a script using the API.

## Risks

A script that minted tokens without `expiresInDays` from an expiring token now gets tokens that expire with it, instead of never. That is the intent.
