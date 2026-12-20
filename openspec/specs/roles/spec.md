# roles Specification

## Purpose
TBD - created by archiving change add-access-control. Update Purpose after archive.

## Requirements

### Requirement: Permission table

Every route under `/api/v1` SHALL require the minimum role in this table, enforced by one guard that runs after authentication and before body parsing and any store or source access; a role below the minimum SHALL give `403` `{"error":"forbidden"}` with the same body for every route. Roles are ordered `viewer` < `editor` < `admin`.

| Route | Minimum role |
| --- | --- |
| `GET /session`, `GET /sources`, `GET /sources/{id}`, `GET /sources/{id}/schema`, `GET /settings`, `GET /dashboards`, `GET /dashboards/{id}`, `GET /dashboards/{id}/versions`, `GET /dashboards/{id}/versions/{version}`, `POST /dashboards/{id}/widgets/{widgetId}/run` | `viewer` |
| `POST /dashboards`, `PUT /dashboards/{id}`, `DELETE /dashboards/{id}`, `POST /dashboards/{id}/revert`, `POST /dashboards/{id}/source`, `POST /dashboards/{id}/widgets/{widgetId}/edit`, `POST /generate` | `editor` |
| `POST /sources`, `POST /sources/test`, `POST /sources/csv`, `PUT /sources/{id}/csv`, `POST /sources/{id}/csv/preview`, `DELETE /sources/{id}`, `PUT /settings`, `GET /runs`, `GET/POST/DELETE /tokens` | `admin` |

A test SHALL enumerate every registered route and fail if one is missing from the table, so a new route cannot ship unguarded. `token` mode (the static token is `admin`) SHALL behave exactly as before. The role is the ceiling and the first check: access grants (`resource-access`) only narrow which dashboards and sources a role applies to, so a viewer's `GET /sources/{id}` can still be `404` for a source with no grant for them. A `403` SHALL happen before the body is read, so a `viewer` posting an invalid body to `POST /generate` gets `403`, not `400`.

#### Scenario: Viewer is read-only

- **WHEN** a `viewer` calls `GET /dashboards`, `POST /dashboards/{id}/widgets/{widgetId}/run`, `POST /sources`, `POST /generate` and `PUT /settings`
- **THEN** the first two succeed and the last three are `403`

#### Scenario: Editor cannot connect

- **WHEN** an `editor` calls `POST /sources`, `POST /sources/test` and `DELETE /sources/{id}`
- **THEN** all three are `403`; the same `editor` can generate and delete a dashboard

#### Scenario: Editor cannot replace a file

- **WHEN** an `editor` calls `PUT /sources/{id}/csv` and `POST /sources/{id}/csv/preview` with a CSV body
- **THEN** both are `403`, before the body is read, and nothing is loaded

#### Scenario: Table is complete

- **WHEN** the routes of the running application are listed
- **THEN** every route has a row, and a route added without a row fails the test

#### Scenario: Guard before body

- **WHEN** a `viewer` sends `POST /generate` with a body that is not JSON
- **THEN** the answer is `403`

#### Scenario: Changing the source needs editor

- **WHEN** a `viewer` calls `POST /dashboards/{id}/source`, and an `editor` with `edit` on the dashboard and `use` on both sources calls it
- **THEN** the first is `403`, before the body is read, and the second is allowed

### Requirement: Audit actor

Every audit entry SHALL carry `actor: { id, kind, label }` of the request that caused it (`kind` `static`, `token` or `user`; `label` the token name or the display name, never a full email address). Entries written before this change SHALL read `actor: null`. `GET /api/v1/runs` SHALL return the field. An actor SHALL NOT be accepted from the request body.

#### Scenario: Who generated

- **WHEN** a user and a token each generate a dashboard
- **THEN** the two entries have the matching `actor.kind` and different `actor.id`

### Requirement: The app follows the role

The app SHALL read the role from `GET /api/v1/session` and not show controls the role cannot use: no source management or settings changes for `viewer` and `editor`, no "Show sample values" switch for `viewer`, no generation or editing controls for `viewer`, no token screen below `admin`. A `403` from the API SHALL show a fixed sentence, never server text. In `oidc` mode the sign-in screen SHALL show one button, labelled with `OIDC_PROVIDER_NAME` as served by `GET /auth/config` (open, returns `{ mode, providerName }`), that goes to `/auth/login`; in `token` mode the screen is unchanged. The app SHALL send `x-paneloom-csrf` on state-changing requests of a cookie session. The access token and the CSRF value SHALL NOT be written to the URL or `localStorage`.

#### Scenario: Viewer's screens

- **WHEN** the app runs with a `viewer` session
- **THEN** there is no "Build", no "Connect PostgreSQL", no "Upload CSV" and no delete control, and the dashboards are readable

#### Scenario: Admin's tokens

- **WHEN** an admin opens the tokens screen, creates a token and closes the dialog
- **THEN** the plaintext was shown once in the dialog and is not in the DOM afterwards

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

### Requirement: Exporting a widget's data needs viewer

`POST /api/v1/dashboards/{id}/widgets/{widgetId}/export` SHALL have an explicit row in the permission table with the minimum role `viewer`, so that anyone who can run a widget can export it. This is the case only because an export returns no row that a run does not return (the same query, the same hidden-column refusal, the same row cap and the same slots and budget); a change that lets an export return more than a run SHALL raise this row to `editor` in the same change. The guard SHALL run before the body is read and before any store or source access, as for every route, and a cookie session SHALL need the CSRF header.

#### Scenario: A viewer exports

- **WHEN** a `viewer` calls the export route for a DataTable with `format=csv`
- **THEN** the answer is `200` with a file

#### Scenario: No credential or no role

- **WHEN** the call has no credential, and then comes from an account whose role is `none`
- **THEN** the answers are `401` and `403` `no_access`, and no query runs

#### Scenario: CSRF

- **WHEN** a cookie session calls the route without `x-paneloom-csrf`
- **THEN** the answer is `403` `csrf` and no query runs

#### Scenario: The table is complete

- **WHEN** the test that enumerates every registered route and method runs
- **THEN** `POST /api/v1/dashboards/:id/widgets/:widgetId/export` has a row, `viewer`

### Requirement: Alerts, reports and webhook destinations have explicit roles

The permission table SHALL have an explicit row for each of these routes: `GET`, `POST /api/v1/alerts`, `GET`, `PATCH`, `DELETE /api/v1/alerts/:id`, `POST /api/v1/alerts/:id/run`, `POST /api/v1/alerts/:id/test`, `GET /api/v1/alerts/:id/runs`, the same seven for `/reports`, `GET /api/v1/webhooks` and `GET /api/v1/webhooks/:id`: minimum role `editor`; `POST /api/v1/webhooks`, `PATCH`, `DELETE /api/v1/webhooks/:id`, `POST /api/v1/webhooks/:id/rotate` and `POST /api/v1/webhooks/:id/test`: minimum role `admin`. A `viewer` SHALL be refused everywhere here (`403` `forbidden`): alerts and reports send data out of the service to people who may not be users, and recipient addresses are personal data, so these are not `viewer` routes. The guard SHALL run before the body is read and before any store or source access, a cookie session SHALL need the CSRF header, and the test that enumerates every registered route and method SHALL find a row for each. `Actor.kind` SHALL gain `job` for the service actor of a fire (`id` `job:<job id>`, role `viewer`, which never signs in and is never returned by the session route).

#### Scenario: The table is complete

- **WHEN** the test that enumerates every registered route and method runs
- **THEN** every route of `jobs-api` has a row, with the roles above

#### Scenario: Roles

- **WHEN** a viewer, an editor and an admin call `POST /alerts`, `GET /webhooks` and `POST /webhooks`
- **THEN** the viewer gets `403` on all, the editor gets `201`/`200`/`403`, the admin gets `201`/`200`/`201` (the first given a valid body)

#### Scenario: CSRF and no credential

- **WHEN** a cookie session calls `POST /alerts` without `x-paneloom-csrf`, and a call has no credential
- **THEN** the answers are `403` `csrf` and `401`, and nothing is stored

### Requirement: Access grants never raise a role

This requirement extends "Permission table" of the living `roles`. The permission table SHALL keep its meaning: the minimum role of a route is checked first, before the body and any store access, and a grant (`resource-access`) SHALL NOT lower it or add a capability. The table SHALL gain these rows: `GET`, `POST /api/v1/dashboards/:id/grants`, `DELETE /api/v1/dashboards/:id/grants/:grantId`, `PATCH /api/v1/dashboards/:id/access`: `editor`; `GET`, `POST /api/v1/sources/:id/grants`, `DELETE /api/v1/sources/:id/grants/:grantId`, `PATCH /api/v1/sources/:id/access`: `admin`; `GET /api/v1/people`: `editor`. The test that enumerates every registered route and method SHALL find a row for each.

#### Scenario: The table is complete

- **WHEN** the test that enumerates every registered route and method runs
- **THEN** each route above has a row with the minimum role above

#### Scenario: A viewer with a manage grant

- **GIVEN** a viewer holding a `manage` grant
- **WHEN** the viewer calls `PATCH /api/v1/dashboards/{id}/access`
- **THEN** the answer is `403` `forbidden` before the dashboard is read

#### Scenario: CSRF and no credential

- **WHEN** a cookie session calls `POST /api/v1/dashboards/{id}/grants` without `x-paneloom-csrf`, and a call has no credential
- **THEN** the answers are `403` `csrf` and `401`, and nothing is stored

### Requirement: Saving a layout needs editor

The permission table SHALL have a row for `PUT /dashboards/{id}/layout` with the minimum role `editor`, beside `PUT /dashboards/{id}`; the guard refuses a `viewer` with `403` before the body is read. The test that enumerates the routes SHALL cover it. On the dashboard the route needs the level `edit` (`resource-access`), as `DELETE` and `/revert` do, and no `use` on the source.

#### Scenario: A viewer

- **WHEN** a `viewer` sends `PUT /dashboards/{id}/layout` with a body that is not JSON
- **THEN** the answer is `403` `forbidden`

#### Scenario: The table is complete

- **WHEN** the routes of the running application are listed
- **THEN** `PUT /dashboards/{id}/layout` has the row `editor`
