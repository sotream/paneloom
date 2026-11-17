## MODIFIED Requirements

### Requirement: Permission table

Every route and method under `/api/v1` SHALL require the minimum role in this table, enforced by one guard that runs after authentication and before body parsing and any store or source access; a role below the minimum SHALL give `403` `{"error":"forbidden"}` with the same body for every route. Roles are ordered `viewer` < `editor` < `admin`. A route and method pair that has no row SHALL need `admin` (the guard fails closed); the only request that needs no role is a method that a url does not serve, which answers `405` after authentication.

| Route | Minimum role |
| --- | --- |
| `GET /session`, `GET /sources`, `GET /sources/{id}`, `GET /sources/{id}/schema` (without `samples`, or with `samples=0`), `GET /settings`, `GET /dashboards`, `GET /dashboards/{id}`, `GET /dashboards/{id}/versions`, `GET /dashboards/{id}/versions/{version}`, `POST /dashboards/{id}/widgets/{widgetId}/run` | `viewer` |
| `GET /sources/{id}/schema?samples=n` with `n` above 0, `POST /dashboards`, `PUT /dashboards/{id}`, `DELETE /dashboards/{id}`, `POST /dashboards/{id}/revert`, `POST /dashboards/{id}/widgets/{widgetId}/edit`, `POST /generate` | `editor` |
| `POST /sources`, `POST /sources/csv`, `DELETE /sources/{id}`, `PUT /settings`, `GET /runs`, `GET/POST/DELETE /tokens` | `admin` |

A test SHALL enumerate every registered route and method (the `405` answers for the other methods are not routes) and fail if one is missing from the table, so a new route or method cannot ship unguarded. `token` mode (the static token is `admin`) SHALL behave exactly as before. A `403` SHALL happen before the body is read, so a `viewer` posting an invalid body to `POST /generate` gets `403`, not `400`.

#### Scenario: Viewer is read-only

- **WHEN** a `viewer` calls `GET /dashboards`, `POST /dashboards/{id}/widgets/{widgetId}/run`, `POST /sources`, `POST /generate` and `PUT /settings`
- **THEN** the first two succeed and the last three are `403`

#### Scenario: Editor cannot connect

- **WHEN** an `editor` calls `POST /sources` and `DELETE /sources/{id}`
- **THEN** both are `403`; the same `editor` can generate and delete a dashboard

#### Scenario: Table is complete

- **WHEN** the routes of the running application are listed
- **THEN** every route has a row, and a route added without a row fails the test

#### Scenario: Guard before body

- **WHEN** a `viewer` sends `POST /generate` with a body that is not JSON
- **THEN** the answer is `403`

#### Scenario: A method with no row needs admin

- **WHEN** `requiredRole` is asked for a method of a url that the table does not list for that method, for example `PATCH /dashboards/{id}`, or for an unknown url
- **THEN** it answers `admin`, not "no role"

#### Scenario: Samples need editor

- **WHEN** a `viewer` calls `GET /sources/{id}/schema?samples=3`, and an `editor` calls it with the setting "Send sample values" on
- **THEN** the first is `403` `forbidden` and the second has samples for the columns that are not hidden

### Requirement: The app follows the role

The app SHALL read the role from `GET /api/v1/session` and not show controls the role cannot use: no source management or settings changes for `viewer` and `editor`, no "Show sample values" switch for `viewer`, no generation or editing controls for `viewer`, no token screen below `admin`. A `403` from the API SHALL show a fixed sentence, never server text. In `oidc` mode the sign-in screen SHALL show one button, labelled with `OIDC_PROVIDER_NAME` as served by `GET /auth/config` (open, returns `{ mode, providerName }`), that goes to `/auth/login`; in `token` mode the screen is unchanged. The app SHALL send `x-paneloom-csrf` on state-changing requests of a cookie session. The access token and the CSRF value SHALL NOT be written to the URL or `localStorage`.

#### Scenario: Viewer's screens

- **WHEN** the app runs with a `viewer` session
- **THEN** there is no "Build", no "Connect PostgreSQL", no "Upload CSV" and no delete control, and the dashboards are readable

#### Scenario: Admin's tokens

- **WHEN** an admin opens the tokens screen, creates a token and closes the dialog
- **THEN** the plaintext was shown once in the dialog and is not in the DOM afterwards

## ADDED Requirements

### Requirement: No role means no access

A signed-in account SHALL hold the role `none` when no group of its ID token maps to a role through `OIDC_ROLE_MAP` and `OIDC_DEFAULT_ROLE` is `none` (its default). The sign-in SHALL succeed and set a session with the role `none`. Every route under `/api/v1`, `GET /session` included, SHALL answer `403` `{"error":"no_access"}` to a session or a bearer JWT with the role `none`, before any rate limit, CSRF or role check, whatever the method. `none` SHALL NOT be a role of an API token. The app SHALL show a screen with the heading "No access", the text "Your account is signed in, but it has no role in Paneloom. Ask an administrator to give you access." and a "Sign out" link to `/auth/logout`, and SHALL NOT show the sign-in button or any other screen.

#### Scenario: Default role none

- **GIVEN** `AUTH_MODE=oidc`, `OIDC_ROLE_MAP=viewer=eng` and no `OIDC_DEFAULT_ROLE`
- **WHEN** a person in the group `other` signs in and calls `GET /session`, `GET /dashboards` and `DELETE /dashboards/{id}`
- **THEN** the sign-in redirects to `/` with a session cookie and each call is `403` `{"error":"no_access"}`; a person in `eng` is a `viewer`

#### Scenario: Bearer JWT

- **WHEN** a bearer JWT of the issuer for a person in no mapped group is sent
- **THEN** the answer is `403` `no_access`, not `401`

#### Scenario: The default is set on purpose

- **GIVEN** `OIDC_DEFAULT_ROLE=viewer`
- **WHEN** a person in no mapped group signs in
- **THEN** the session role is `viewer`

#### Scenario: The screen

- **WHEN** the app starts with a cookie session whose `GET /session` answers `403` `no_access`
- **THEN** the heading "No access" and the "Sign out" link are shown and the sign-in button is not
