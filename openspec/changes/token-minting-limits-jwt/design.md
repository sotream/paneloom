## Decisions

1. **Which requirement:** `token-minting-limits` is not archived, so "Minting limits" is not in the living `api-tokens` spec yet. This delta is therefore ADDED against `api-tokens` and extends the requirement of the same name that `token-minting-limits` adds. When both are archived, the requirement text below replaces the earlier one (archive `token-minting-limits-jwt` after it).
2. **The cap key** is `actor.expiresAt !== undefined`, not the actor kind. API tokens set it (`null` = no expiry, no cap), JWTs set it from `exp`, sessions and the static token leave it unset.
3. **JWT expiry** is `exp * 1000` ms. The verifier requires `exp` to be a number (with 60 s tolerance for clock skew), so it is always present.
4. **Cookie session stays uncapped, on purpose:** the owner's way to mint long-lived machine tokens is a signed-in admin (the Access page). The session actor has no `expiresAt`; a test mints with no expiry and 365 days from a session.
5. Error shape and omitted-`expiresInDays` behaviour are the ones of `token-minting-limits`.

## Risks

A script that used a short-lived admin JWT to mint tokens without `expiresInDays` now gets tokens that expire with the JWT. Use a session or the static token to mint long-lived ones.
