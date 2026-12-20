## MODIFIED Requirements

### Requirement: No role means no access

A signed-in account SHALL hold the role `none` when no group of its ID token maps to a role through `OIDC_ROLE_MAP` and `OIDC_DEFAULT_ROLE` is `none` (its default). The sign-in SHALL succeed and set a session with the role `none`. Every route under `/api/v1`, `GET /session` included, SHALL answer `403` `{"error":"no_access","actor":{"label":"<label>"}}` to a session or a bearer JWT with the role `none`, before any rate limit, CSRF or role check, whatever the method. The label is the public display label of the account, cut at `@`. To a cookie session the answer SHALL also carry `"csrf"`, the session's CSRF value (the same value `GET /session` returns to a cookie session with a role), so that the person can sign out (see `oidc-login`, "Sign-out is POST only"). A bearer JWT gets no `csrf`. `none` SHALL NOT be a role of an API token. The app SHALL show the No access screen of `sign-in-page` ("The No access screen"), whose "Sign out" signs out with `POST /auth/logout` (a failed sign-out is shown as `sign-in-page` says, "The No access screen"), and SHALL NOT show the sign-in button or any other screen.

#### Scenario: Default role none

- **GIVEN** `AUTH_MODE=oidc`, `OIDC_ROLE_MAP=viewer=eng` and no `OIDC_DEFAULT_ROLE`
- **WHEN** a person in the group `other` signs in and calls `GET /session`, `GET /dashboards` and `DELETE /dashboards/{id}`
- **THEN** the sign-in redirects to `/` with a session cookie and each call is `403` with `"error":"no_access"`; a person in `eng` is a `viewer`

#### Scenario: Bearer JWT

- **WHEN** a bearer JWT of the issuer for a person in no mapped group is sent
- **THEN** the answer is `403` `no_access`, not `401`

#### Scenario: The default is set on purpose

- **GIVEN** `OIDC_DEFAULT_ROLE=viewer`
- **WHEN** a person in no mapped group signs in
- **THEN** the session role is `viewer`

#### Scenario: The screen

- **WHEN** the app starts with a cookie session whose `GET /session` answers `403` `no_access`
- **THEN** the heading "No access" and the "Sign out" button are shown and the sign-in button is not

#### Scenario: The CSRF value of a cookie session with no role

- **GIVEN** a cookie session with the role `none`
- **WHEN** it calls `GET /session`
- **THEN** the answer is `403` with `"error":"no_access"` and a non-empty `csrf`, that value signs the person out with `POST /auth/logout`, and the same request with a bearer JWT of a person with no role carries no `csrf`
