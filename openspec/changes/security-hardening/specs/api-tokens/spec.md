## REMOVED Requirements

### Requirement: The API default is no expiry

**Reason**: A token that never expires by default is the L5 finding; the default is 90 days.
**Migration**: Send `neverExpires: true` for a token without expiry. Existing tokens keep their expiry.

## ADDED Requirements

### Requirement: The API default is 90 days

`POST /api/v1/tokens` without `expiresInDays` SHALL create a token that expires in 90 days. A token without expiry SHALL need `neverExpires: true` (`expiresAt: null`). `neverExpires` with `expiresInDays`, or with any value but `true`, SHALL be `400` `invalid_request`. `expiresInDays` SHALL stay an integer from 1 to 365; `null` SHALL stay `400`. Existing tokens SHALL keep their expiry. This replaces "absent means no expiry" in "Token lifecycle".

#### Scenario: Omitted means 90 days

- **WHEN** a script posts `{ name, role }`
- **THEN** the answer is `201` with `expiresAt` 90 days after creation

#### Scenario: Never is explicit

- **WHEN** a script posts `{ name, role, neverExpires: true }`
- **THEN** the answer is `201` with `expiresAt: null`

#### Scenario: Refused shapes

- **WHEN** a script posts `neverExpires: true` with `expiresInDays: 30`, `neverExpires: false`, and `expiresInDays: null`
- **THEN** each is `400` `invalid_request`

### Requirement: The default and never under a parent with an expiry

A token minted by a bearer API token or JWT that expires SHALL, without `expiresInDays`, expire at the earlier of 90 days and the minting credential's own expiry. `neverExpires: true` SHALL then be `400` `expires_after_parent` with `maxExpiresAt`. A session or the static `AUTH_TOKEN` has no parent. This replaces "an omitted `expiresInDays` SHALL give the minting token's own expiry" in "Minting limits".

#### Scenario: Short parent

- **GIVEN** an admin token that expires in 30 days
- **WHEN** it creates a token with no expiry field, and another with `neverExpires: true`
- **THEN** the first expires with its parent; the second is `400` `expires_after_parent`

### Requirement: The form sends never as neverExpires

"No expiration" of the create dialog SHALL send `neverExpires: true` and no `expiresInDays`; the other options keep `expiresInDays` 30, 90 or 365. The default option stays "90 days".

#### Scenario: No expiration

- **WHEN** an admin selects "No expiration" and creates a token
- **THEN** the request body has `neverExpires: true` and no `expiresInDays`
