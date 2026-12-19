## ADDED Requirements

### Requirement: A session lives in the store

A sign-in SHALL insert a `sessions` row (`sid`, `person_id`, `expires_at` = the store's `now()` plus `SESSION_TTL`) with the `sid` of the sealed cookie. The cookie SHALL be accepted only while its row exists and has not expired, else `401`; a store error SHALL NOT be `401`. Expired rows SHALL be deleted at each sign-in. A cookie with no row, such as one sealed before this change, SHALL be refused.

#### Scenario: A live session

- **GIVEN** a person signed in
- **WHEN** a request carries the cookie
- **THEN** it is accepted, and one `sessions` row with that `sid` and the person's id exists

#### Scenario: A copied cookie after sign-out

- **GIVEN** a cookie copied before the person signed out with a valid `POST /auth/logout`
- **WHEN** the copy is sent
- **THEN** the answer is `401`, and the row is gone

#### Scenario: A row deleted by an operator

- **WHEN** the row of a live session is deleted with SQL
- **THEN** the next request with that cookie is `401`, and other sessions of the person still work

#### Scenario: Old cookies

- **GIVEN** a cookie sealed before the upgrade
- **WHEN** it is sent after it
- **THEN** the answer is `401` and the person signs in again

### Requirement: Sign-out ends the session in the store

A valid `POST /auth/logout` (the rules of "Sign-out is POST only" unchanged) SHALL delete the row of the session before it answers. A refused `POST` SHALL delete nothing. If the delete fails the answer SHALL be an error and the cookie SHALL NOT be cleared.

#### Scenario: Sign-out deletes the row

- **WHEN** a person posts a valid sign-out
- **THEN** the answer is as before and no `sessions` row with that `sid` exists

#### Scenario: A refused sign-out

- **WHEN** the CSRF rule fails
- **THEN** the answer is `403` `csrf` and the row is still there

### Requirement: The session lifetime bounds the role

`SESSION_TTL` SHALL be 300 to 86400 seconds (default 28800); a larger value is a configuration error naming the variable. This replaces the upper bound of 604800 in "Configuration and discovery". The role and the groups of a session are those of the sign-in; a change at the provider is seen at the next sign-in, at most `SESSION_TTL` later. A bearer JWT is unchanged.

#### Scenario: The upper bound

- **WHEN** `serve` starts in `oidc` mode with `SESSION_TTL=86401`, and with `86400`
- **THEN** the first exits `1` naming `SESSION_TTL`, the second starts

#### Scenario: Token mode

- **WHEN** `AUTH_MODE=token` is used with a token
- **THEN** no `sessions` row is read or written
