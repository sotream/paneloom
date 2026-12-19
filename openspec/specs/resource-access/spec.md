# resource-access Specification

## Purpose
TBD - created by archiving change share-effective-level. Update Purpose after archive.

## Requirements

### Requirement: A grant shows what it gives

Each grant in the answers of `GET` and `POST /api/v1/dashboards/:id/grants` and `GET` and `POST /api/v1/sources/:id/grants` SHALL carry `effectiveLevel` beside `level`: the level the grant gives its principal after the role ceiling of "Access grants never raise a role", computed by the same rule as a request. For a `user`, the role SHALL be the one stored in `people` (the last sign-in); for a `token`, the current `api_tokens.role`; for a `group`, there is no ceiling and `effectiveLevel` SHALL equal `level`. On a dashboard the ceiling of `viewer` is `view` and of `editor` and `admin` is `manage`; on a source every role reaches `use`. `effectiveLevel` SHALL be `null` when the grant gives nothing: a person with no role or no stored role, a person not in `people`, and a token that is revoked, expired or unknown. It SHALL NOT depend on the resource's `mode`, and it SHALL never be higher than what a request by that principal gets from the grant.

Each grant SHALL also carry `limit`, which says why `effectiveLevel` differs from `level`, and is absent when it does not: `"role"` when the role ceiling lowers the level (`effectiveLevel` is a level below `level`); `"unknown_role"` when the principal is a person whose stored role is `NULL` (no role at the last sign-in, or recorded before the role was stored), `effectiveLevel` being `null`; `"inactive"` when the principal cannot act at all (a token that is revoked, expired or unknown, a person not in `people`), `effectiveLevel` being `null`. A group never has `limit`. Each grant in the answers of `GET /api/v1/dashboards/:id/grants` and `GET /api/v1/sources/:id/grants` SHALL also carry `self: true` when it is the caller's own: a `user` grant whose id is the caller's actor id, a `token` grant whose id is the calling API token's id, or a `group` grant whose name is one of the caller's groups (the groups the request carries, `oidc-login`). On every other grant `self` SHALL be absent (never `false`), so the answer names nobody else and exposes no id that was not in it. `self` is computed from the request, not stored, and it is never present in the answer of `POST .../grants` (nobody grants to themselves or to a group they are in, so a grant written by the caller is never their own). `GET /api/v1/session` is unchanged. All three fields are read-only: a body that carries `effectiveLevel`, `limit` or `self` is `400` like any other unknown key.

#### Scenario: A viewer's edit grant

- **GIVEN** a restricted dashboard and a person whose last sign-in had the role `viewer`
- **WHEN** a manager grants them `edit` and reads `GET /dashboards/{id}/grants`
- **THEN** the `POST` answer and the list both show `level: "edit"`, `effectiveLevel: "view"`, `limit: "role"`

#### Scenario: An editor's grant is unchanged

- **WHEN** a person whose last role is `editor` holds `manage`
- **THEN** the grant shows `level: "manage"`, `effectiveLevel: "manage"` and no `limit`

#### Scenario: Unknown role

- **GIVEN** a person recorded in `people` with no role
- **THEN** their grant shows `effectiveLevel: null`, `limit: "unknown_role"`

#### Scenario: A token

- **GIVEN** a grant of `manage` to a token of role `viewer`, and one to a revoked token
- **THEN** the first shows `effectiveLevel: "view"`, `limit: "role"`, the second `effectiveLevel: null`, `limit: "inactive"`

#### Scenario: A group

- **WHEN** a group holds `edit`
- **THEN** its grant shows `effectiveLevel: "edit"` and no `limit`

#### Scenario: The answer agrees with the request

- **GIVEN** a restricted dashboard and a viewer holding a grant of `edit`
- **WHEN** the viewer reads the dashboard and tries `PUT`
- **THEN** the read is `200` and `PUT` is `403`, as `effectiveLevel: "view"` says

#### Scenario: The caller's own grant

- **GIVEN** a restricted dashboard with a `manage` grant to person A, an `edit` grant to person B and a `view` grant to the group `analysts`
- **WHEN** A, who is in `analysts`, reads `GET /dashboards/{id}/grants`
- **THEN** A's grant and the `analysts` grant carry `self: true`, B's grant has no `self` key, and the answer holds no id other than the principals' ids it held before

#### Scenario: Nobody else's self

- **WHEN** an admin who holds no grant and is in no granted group reads the same list
- **THEN** no grant carries `self`

#### Scenario: A token caller

- **GIVEN** a source with a `use` grant to the `admin` API token T
- **WHEN** another `admin` token reads `GET /sources/{id}/grants`, and then T reads it
- **THEN** the first answer has no `self`, the second has `self: true` on T's grant

#### Scenario: Read-only

- **WHEN** `POST /dashboards/{id}/grants` carries `"self": true`
- **THEN** the answer is `400` and nothing is stored

### Requirement: The people directory carries the role

`people` SHALL gain a nullable `role`, written with the label each time a person is recorded (a sign-in, or a bearer JWT at most once in 10 minutes per id): the role of that actor, `viewer`, `editor` or `admin`, and `NULL` for no role. `GET /api/v1/people?q=` SHALL answer `{ people: [{ id, label, role }] }`, `role` being that value or `null`; the rest of the answer (at most 20, the label without an email address, `editor` or above) is unchanged.

#### Scenario: The role of the last sign-in

- **GIVEN** a person who signed in as `viewer` and later as `editor`
- **THEN** `GET /people?q=` lists them with `role: "editor"`

#### Scenario: No role

- **WHEN** a person with no role at the provider signs in
- **THEN** they are listed with `role: null`

#### Scenario: Before the migration

- **GIVEN** a `people` row written before `0018_people_role.sql`
- **THEN** it is listed with `role: null` until the person signs in again

### Requirement: The grant list names the owner's level

The answer of `GET /api/v1/dashboards/:id/grants` SHALL carry `owner` beside `mode` and `grants`: `{ principal: { kind, id, label }, role, effectiveLevel, limit? }` for the dashboard's owner, or `null` for a dashboard with no owner. `role` is the owner's stored role (`people.role` for a person, the current `api_tokens.role` for a token, `admin` for the static token), `null` when unknown. Unlike a grant's, the owner's `effectiveLevel` SHALL be the level the owner has on this dashboard by the same rule as a request, mode included (`levelOf`): `manage` for an `editor` or `admin` owner; for a `viewer` owner `view` on an open dashboard and `null` on a restricted one; `null` for a revoked or expired token or an owner with no role. `limit` SHALL be `"role"` when the owner's role keeps them below `manage` (a `viewer` owner, either mode), `"unknown_role"` for a person with a `NULL` role, `"inactive"` for a token that is revoked, expired or unknown, and absent for `manage`. `owner` SHALL also carry `self: true` when the caller is the owner (the same principal kind and id), and no `self` key otherwise. The label follows the rules of grants (no email address). The `POST` answer, which is one grant, is unchanged.

#### Scenario: An editor owner

- **WHEN** an editor's own dashboard's grants are read
- **THEN** `owner` is that person with `role: "editor"`, `effectiveLevel: "manage"` and no `limit`

#### Scenario: A demoted owner

- **GIVEN** a dashboard whose owner signed in last as `viewer`
- **WHEN** an admin reads its grants while it is open, and again after restricting it
- **THEN** `owner` shows `role: "viewer"`, `limit: "role"`, `effectiveLevel: "view"` the first time and `null` the second

#### Scenario: Owner role unknown

- **GIVEN** an owner whose `people.role` is `NULL`
- **THEN** `owner` shows `role: null`, `effectiveLevel: null`, `limit: "unknown_role"`

#### Scenario: The owner reads the list

- **WHEN** the owner of a dashboard reads its grants, and then an admin reads them
- **THEN** `owner` carries `self: true` in the first answer and has no `self` key in the second

### Requirement: Resources are open or restricted and carry grants

`dashboards` and `sources` SHALL each have `access`, `open` or `restricted`, default `open`. A grant SHALL name a principal (`user` by actor id, `group` by the exact claim value, `token` by API token id) and a level: `view`, `edit` or `manage` on a dashboard, `use` on a source. Dashboard grants and source grants SHALL be stored separately, each row deleted with its resource. A principal's level on a resource SHALL be the highest of its own grant and the grants of its groups. A dashboard SHALL have an owner, stored as `owner_id` and `owner_kind` (`user`, `token` or `static`, a `CHECK`; both set or both NULL), the actor that created it. The owner SHALL be matched by kind AND id, never by id alone, because the id spaces are not disjoint (an OIDC `sub`, hence a user id, is arbitrary text and can equal `static` or the id of a token). The migration backfills both from the actor of the first version (its `actor_id` and `actor_kind`); when there is no such actor, or its kind is none of the three, both stay NULL, which means no owner and no owner rights. A grant's `level` is checked in the store: `dashboard_grants.level` is `view`, `edit` or `manage`, `source_grants.level` is `use`. The role of the request SHALL stay the ceiling: an actor is allowed when the role meets the minimum of the route in the permission table (`roles`) **and** the resource is `open`, or the actor is an `admin`, or the actor's level is at least the level the route needs. On an `open` dashboard the level is `view` for `viewer`, `edit` for `editor`; the owner has `manage` on theirs while their role is `editor` or above; on a `restricted` one it is the lower of the grant and the role (a `viewer` is never above `view`). The static token and an `admin` of any kind SHALL see every resource.

#### Scenario: A grant cannot raise a role

- **GIVEN** a restricted dashboard with an `edit` grant for a person whose role is `viewer`
- **WHEN** that person calls `PUT /api/v1/dashboards/{id}`
- **THEN** the answer is `403` `{"error":"forbidden"}` from the permission table, before the dashboard is read

#### Scenario: A grant can lower what a role allows

- **GIVEN** a restricted dashboard with a `view` grant for an `editor`
- **WHEN** the editor runs a widget and then calls `PUT /api/v1/dashboards/{id}`
- **THEN** the run is `200` and the save is `403` `forbidden`

#### Scenario: A group grant and a user grant combine

- **GIVEN** a user with a `view` grant and a group of the same user with an `edit` grant on one dashboard
- **WHEN** the user saves it
- **THEN** the save is accepted

#### Scenario: Admin and static token see everything

- **WHEN** an `admin` session, an admin API token and the static token list dashboards and sources that are all restricted with no grant
- **THEN** all are listed to all three

#### Scenario: A user whose sub equals a token id or static gets no owner rights

- **GIVEN** a dashboard owned by an API token with id `T` (`owner_kind` `token`), and a dashboard owned by the static token (`owner_kind` `static`), and a person of the identity provider whose `sub` makes the user id equal `T` in the first case and `static` in the second
- **WHEN** that person (role `editor`) calls the owner-only routes of each dashboard (grants, access)
- **THEN** both are `404` or `403` as for any editor without a grant, and the real owner keeps `manage`

#### Scenario: An owner of unknown kind

- **GIVEN** an existing dashboard whose first version has an actor of a kind other than `user`, `token` or `static`, or no actor
- **WHEN** the migration runs
- **THEN** its `owner_id` and `owner_kind` are both NULL, and nobody has owner rights on it (an `admin` and a `manage` grantee still manage it)

### Requirement: What a caller cannot see does not exist

For every route that has a dashboard id, a source id or a job id, the row SHALL be looked up and the caller's level computed in one statement. No level SHALL answer exactly what an unknown id answers on that route: the same status, the same body (`dashboard_not_found`, `source_not_found`, `alert_not_found`, `report_not_found`, `version_not_found`, `widget_not_found` after the dashboard is found), the same headers, with no query run, no run slot, no budget unit, no model reservation and no audit row. A level below the need of the route SHALL answer `403` `{"error":"forbidden"}`. A body field that names a resource (`sourceId`) SHALL follow the same rule. Lists (`GET /dashboards`, `GET /sources`, `GET /alerts`, `GET /reports`) SHALL contain only resources the caller can see, applied before ordering and paging, so that `next` and the offset do not depend on hidden rows; `GET /dashboards?sourceId=` of a hidden source SHALL answer an empty list; `dashboardCount` SHALL count visible dashboards. A malformed id SHALL stay `404` as today.

#### Scenario: Hidden equals unknown

- **GIVEN** a restricted dashboard A that a viewer has no grant for and an id that does not exist
- **WHEN** the viewer calls `GET`, `PUT`, `DELETE`, `/versions`, `/versions/1`, `/chat`, `/widgets/{w}/run`, `/widgets/{w}/export`, `/widgets/{w}/copy` and `/widgets/{w}/choices` for each id
- **THEN** the two sets of answers are equal in status, body and headers (apart from `x-request-id` and `traceparent`), and no widget ran

#### Scenario: Visible but not allowed

- **GIVEN** the viewer has a `view` grant on A
- **WHEN** the viewer calls `DELETE /api/v1/dashboards/{A}`
- **THEN** the answer is `403` `forbidden` (the role table answers it first for a viewer; for an editor with `view` it is the level)

#### Scenario: Lists leave hidden rows out

- **GIVEN** 30 dashboards of which 20 are restricted without a grant for the caller, and `limit=5`
- **WHEN** the caller pages through `GET /dashboards`
- **THEN** only the 10 visible dashboards are returned in order, `next` is null after the last, and `GET /sources` reports `dashboardCount` of visible dashboards

#### Scenario: A hidden source in a body

- **WHEN** an editor posts `POST /generate` or `POST /dashboards` with the `sourceId` of a restricted source without a grant, and then with an unknown id
- **THEN** both answers are `404` `source_not_found`, the model budget is not reserved and nothing is stored

### Requirement: A dashboard grant runs what is saved; the schema needs the source grant

A level on a dashboard SHALL be enough to read it and its versions (`view`), and to run, export and copy its widgets (`view`), whether or not the caller can see its source. Every route that reads the source's schema or sends it to a model SHALL need `use` on the source in addition to its dashboard level: `POST /generate`, `POST /dashboards/{id}/widgets/{widgetId}/edit`, `POST /dashboards/{id}/chat`, `GET /dashboards/{id}/chat` (its stored assistant turns were written after the model saw the schema), `PUT /dashboards/{id}`, `POST /dashboards`, a change of source, `GET /sources/{id}`, `GET /sources/{id}/schema` and `GET /sources/{id}/suggestions`; without it these answer `404` `source_not_found`. `DELETE /dashboards/{id}` and `POST /dashboards/{id}/revert` read no source and SHALL need `edit` on the dashboard only. A run answer for a caller without `use` SHALL omit `hints` and `repeats`. The source of a dashboard SHALL be read only through a function that takes the authorized dashboard and a purpose, `run` (no source grant check) or `use` (the grant checked, `404` `source_not_found` without it); every model route and the save path SHALL call it with `use`, and the unfiltered lookup SHALL NOT be reachable from any route module. `POST .../copy` without `use` SHALL list only the schema lines of the tables the widget's query uses (its base table and its joins), and never a relation of another table. `executeWidget` SHALL accept only a dashboard that the access lookup returned. The hidden-column rules, the cost guard, the row cap and the budgets SHALL be unchanged.

#### Scenario: A viewer runs a dashboard over a hidden source

- **GIVEN** a viewer with a `view` grant on a restricted dashboard and no grant on its source
- **WHEN** the viewer runs and exports a widget, and requests `GET /sources/{sourceId}`, `GET /sources/{sourceId}/schema` and `GET /sources/{sourceId}/suggestions`
- **THEN** the run and the export are `200` and the three source routes are `404` `source_not_found`

#### Scenario: An editor without the source cannot change the dashboard

- **GIVEN** an editor with an `edit` grant on the dashboard and no `use` on its source
- **WHEN** the editor calls `PUT /dashboards/{id}`, `POST /dashboards/{id}/chat` and `POST /dashboards/{id}/widgets/{w}/edit`
- **THEN** each is `404` `source_not_found` and no model call or validation against the source happens

#### Scenario: The chat thread needs the source

- **GIVEN** a dashboard with a stored chat thread, and a caller with `view` on it and no `use` on its source
- **WHEN** the caller calls `GET /dashboards/{id}/chat`
- **THEN** the answer is `404` `source_not_found`, and with `use` it is `200`

#### Scenario: Delete and revert need no source grant

- **GIVEN** an editor with `edit` on the dashboard and no `use` on its source
- **WHEN** the editor calls `DELETE /dashboards/{id}` on one dashboard and `POST /dashboards/{id}/revert` on another
- **THEN** both succeed, and with only `view` both are `403` `forbidden`

#### Scenario: No source facts in a run answer

- **GIVEN** a joined widget whose plan would give an index hint and a row-counting widget whose id-like column repeats, and a caller with `view` and no `use`
- **WHEN** each is run
- **THEN** the answers have neither `hints` nor `repeats`, and with `use` they have them

#### Scenario: No unfiltered source lookup

- **WHEN** the source files of `packages/backend/src` are searched for the unfiltered source lookup
- **THEN** it is named only in `store.ts`, and `executeWidget` reads its source from the authorized dashboard

#### Scenario: Copy for AI is cut

- **GIVEN** a source with tables `orders`, `customers` and `salaries`, a widget over `orders` joined to `customers`, and a caller without `use`
- **WHEN** the caller copies the widget for AI
- **THEN** the schema lines name `orders` and `customers` only

### Requirement: A restricted source is not exposed through a dashboard

A dashboard on a `restricted` source SHALL be `restricted` and SHALL NOT be set `open` while its source is `restricted` (`409` `source_restricted`, an `admin` included). `POST /dashboards` and `POST /generate` SHALL create such a dashboard restricted with its creator as owner whatever `RESOURCE_ACCESS_DEFAULT` says, and a change of source onto a restricted source SHALL restrict the dashboard in the same transaction. `PATCH /sources/{id}/access` with `restricted` SHALL be refused with `409` `dashboards_open` and a body `{ dashboards: [{ id, title }] }` while any dashboard of the source is `open`, unless the body has `restrictDashboards: true`, which restricts them all in the same transaction and writes one `access` audit entry per dashboard. The check and the write SHALL be serialized by a lock on the source row, always taken before any dashboard row lock: creating or moving a dashboard and setting a dashboard `open` SHALL read the source's mode under `FOR SHARE`, and the source's `access` change SHALL take `FOR UPDATE`, so that no dashboard is `open` on a `restricted` source after any interleaving. The `409` body of `dashboards_open` SHALL be `{ dashboards: [{ id, title, jobs }], jobs }`, where `jobs` counts the alerts and reports on those dashboards whose creator's live level on the dashboard would be below `edit` once it is restricted (the claim's rule: the lower of the role ceiling and the access level, at least `edit`). `restrictDashboards` SHALL be accepted on `PATCH /sources/{id}/access` only; `PATCH /dashboards/{id}/access` takes `{ mode }` and nothing else. Setting a source back to `open` SHALL leave its dashboards restricted.

#### Scenario: A use grantee creates a dashboard on an HR source

- **GIVEN** a restricted source and an editor with `use` on it, and `RESOURCE_ACCESS_DEFAULT=open`
- **WHEN** the editor creates a dashboard on it, and then calls `PATCH /dashboards/{id}/access` with `open`
- **THEN** the dashboard is restricted with the editor as owner, viewers without a grant get `404`, and the `PATCH` is `409` `source_restricted`

#### Scenario: Restricting a source with open dashboards

- **GIVEN** a source with 2 open dashboards
- **WHEN** an admin sends `PATCH /sources/{id}/access` with `restricted`, and then again with `restrictDashboards: true`
- **THEN** the first is `409` `dashboards_open` listing the two, and the second restricts the source and both dashboards in one transaction with three `access` audit entries

#### Scenario: A create races a restriction

- **GIVEN** a source that is `open` and an editor creating a dashboard on it, with the create held after it read the source and before it commits, and an admin restricting the source (with `restrictDashboards: true`) at the same time
- **WHEN** both finish, in either order
- **THEN** no dashboard of the source is `open`: the create either committed first and was restricted by the admin's request, or saw `restricted` and was created restricted

#### Scenario: A dashboard opened while its source is restricted

- **GIVEN** a restricted dashboard on an open source, an owner setting it `open`, and an admin restricting the source at the same time
- **WHEN** both finish
- **THEN** the dashboard is `restricted` or the source `PATCH` is `409` `dashboards_open`, never an `open` dashboard on a `restricted` source

#### Scenario: The jobs at risk are counted

- **GIVEN** an open dashboard with one report by a non-owner editor without a grant, and one by an owner token whose stored role is `viewer`
- **WHEN** an admin sends `PATCH /sources/{id}/access` with `restricted`
- **THEN** the `409` body has `jobs` 2 for that dashboard and in total (the owner token fails the role ceiling), and `PATCH /dashboards/{id}/access` with `restrictDashboards` is `400`

#### Scenario: A move onto a restricted source

- **GIVEN** an open dashboard that never held a widget
- **WHEN** an editor with `use` on both sources moves it to a restricted source
- **THEN** it is restricted afterwards

### Requirement: Who may grant and revoke

A grant SHALL be created, changed or revoked by a caller who has `manage` on the dashboard and the role `editor` or above, or by an `admin`; on a source only by an `admin`. A holder of `edit` or `view` SHALL NOT grant at all (`403` `forbidden`). A caller SHALL NOT grant a level above their own, change their own grant, or revoke the owner, whose access is not a grant row. `PATCH /dashboards/{id}/access` with `{ "mode": "open" | "restricted" }` SHALL need `manage`; the same on a source needs `admin`. A body with any other key or value SHALL be `400`. A grant to a principal that already has one SHALL change its level (`200`), not add a row. A grant or a change of mode SHALL write an `access` audit entry (`audit-log`) in the same transaction.

#### Scenario: A viewer cannot manage

- **GIVEN** a viewer holding `manage` through a grant
- **WHEN** the viewer calls `POST /dashboards/{id}/grants`
- **THEN** the answer is `403` `forbidden` from the permission table

#### Scenario: No grant above one's own

- **GIVEN** an editor with `manage` on a dashboard and another editor with only `edit`
- **WHEN** the manager posts a grant of `edit` to a colleague, and the `edit` holder posts a grant of `view`
- **THEN** the first is `201` and the second is `403` `forbidden`

#### Scenario: The owner of an open dashboard restricts it

- **GIVEN** an editor who created a dashboard and no grant row
- **WHEN** the editor calls `PATCH /dashboards/{id}/access` with `restricted`
- **THEN** the answer is `200`, the editor still reads and edits it, and other editors get `404` for it

#### Scenario: Source grants are admin only

- **WHEN** an editor calls `POST /sources/{id}/grants` for a source they can see
- **THEN** the answer is `403` `forbidden`

### Requirement: Jobs are re-authorized at every claim

Creating or changing an alert or a report SHALL need the role `editor` and `edit` on its dashboard; it SHALL NOT need `use` on the source. The check of the level SHALL come before `widget_not_found`, `not_alertable`, any configuration issue and the `JOBS_MAX` count, so a caller with `view` gets `403` `forbidden` and learns nothing of the widgets. The job row SHALL keep its creator as today (`created_by_id`, `created_by_kind`, `created_by_label`) and SHALL add `created_by_groups` (`text[] NOT NULL DEFAULT '{}'`) and `created_by_role` (`text`, nullable). Both SHALL be written at creation and by an admin takeover (a `PATCH` by an `admin`, which replaces the stored creator, groups and role with the admin's) and at no other time: a `PATCH` by a caller who is not an admin SHALL NOT rewrite or refresh them, so they stay those of the creator at creation. Listing, reading, changing and deleting a job and listing its runs SHALL need `edit` on its dashboard; a job on a dashboard the caller cannot see SHALL be absent from lists and `404` by id (the lists are in `jobs-api`). Run now and Test (`POST .../run`, `POST .../test`) SHALL be authorized by the CALLER's own row, not by the creator's: the route SHALL load the dashboard with `findDashboard(..., { actor: req.actor, need: "edit" })` and hand the resulting `Authorized` row to `readAlert` and `readReport` (these take that row; they do not load the dashboard through the job dependencies of the scheduler). Run now SHALL keep running as the `job:<id>` actor (`jobActor` in `jobs/run-widget.ts`) through `executeWidget`; its result SHALL go to the caller only, and the only write SHALL be the `manual` row of `job_runs` (`recordManualRun`): no state, no counter, no notice, no delivery. Test SHALL refuse with `409` `access_lost` (the fixed sentence "The creator of this job no longer has access to its dashboard.") when the creator's live level, computed as at a claim, fails the claim rule below; the refusal SHALL come before any query, send nothing and write no audit entry of a send. Only the scheduler's claim SHALL use the claim check, through the `loadDashboard` of the scheduler's handlers in `jobs/handlers.ts`; the routes SHALL NOT use it. At each claim the scheduler SHALL compute the creator's live level as the lower of the role ceiling and the access level, and SHALL require `edit` or more. The check SHALL apply on open and restricted dashboards alike. The role ceiling SHALL depend on the creator's kind: `static` is `admin`; `token` is the token's `api_tokens.role` read at the claim (with the revoked and expired checks as today), and its `created_by_role` is ignored; `user` is the role in `people` read at the claim, where no row or NULL counts as below `editor`; any other kind, a NULL kind and the kind `job` SHALL fail closed (the job is paused). The ceiling SHALL be `editor` or above. The access level is `manage` for the owner of the dashboard, else a grant of `edit` or `manage` to the creator's id or to one of the groups in `people` (read at the claim); an admin role needs none. When the check fails the scheduler SHALL pause the job, run nothing, send nothing and write one `job` audit entry (`audit-log`, "A paused job is recorded"). The pause SHALL set `enabled` to false and `disabled_reason` to `access_lost` (the `^[a-z_]{1,40}$` check of `0016_alerts_reports.sql` admits it) and leave `next_run_at`, the state, the counters, `last_value`, `last_checked_at` and `last_error_class` untouched; the job's view SHALL show `enabled: false`, `disabledReason: "access_lost"`, `nextRunAt` as kept, the state fields as before, and `createdBy` as `{ kind, label }` only. A job paused for `access_lost` MAY be resumed by `PATCH` `enabled: true` by a caller with `edit`; the next claim SHALL pause it again while the creator is still unauthorized, and only an admin `PATCH` (which restamps the creator) SHALL make the resume last. The check happens at the claim: a grant, a level or an `owner_id` changed between the claim and the fire SHALL NOT be rechecked (accepted, and stated in `docs/security.md`). No route changes the role of an API token and none is added; a test that demotes a token SHALL do it with SQL on `api_tokens`. A person who leaves a group or is demoted at the identity provider is seen at the claim after their next sign-in.

#### Scenario: The grant is revoked

- **GIVEN** an editor with an `edit` grant who created a report on a restricted dashboard, and the grant then deleted
- **WHEN** the report's next fire is claimed
- **THEN** the job is paused with `access_lost`, no query ran, no message was queued, and one `job` audit entry exists

#### Scenario: The grant is lowered

- **GIVEN** the same report and a repeated `POST` of the grant to the editor at level `view`, on the same grant row
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost` and nothing is sent

#### Scenario: An open dashboard later restricted

- **GIVEN** a report created by an editor who is not the owner, on an open dashboard, and the dashboard then set to restricted with no grant for that editor
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`; with an `edit` grant for one of the editor's stored groups it runs

#### Scenario: An owner's job survives a grant change

- **GIVEN** a report created by the owner of a dashboard
- **WHEN** the dashboard is restricted and its grants are all removed
- **THEN** the next fire runs

#### Scenario: An owner token demoted

- **GIVEN** a report created by an API token of role `editor` that owns the dashboard, which is restricted, and the token's stored role then changed to `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost` and nothing is sent

#### Scenario: A grantee token demoted

- **GIVEN** a report created by an `editor` token with an `edit` grant, and the token then set to `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: A person's stored role is below editor

- **GIVEN** a job whose creator's stored role is `viewer` (a job row written by a migration or a restore) on a restricted dashboard the creator owns
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: An admin token demoted

- **GIVEN** a report created by an admin API token on a restricted dashboard, and the token's stored role later changed to `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: A job on a hidden dashboard

- **GIVEN** an editor with no grant on a restricted dashboard that has an alert
- **WHEN** the editor lists alerts and calls `GET`, `PATCH`, `POST .../run` on it
- **THEN** the list omits it and the calls are `404` `alert_not_found`

#### Scenario: A viewer's grant is not enough to send data out, and learns no widget type

- **GIVEN** an editor with a `view` grant on a dashboard
- **WHEN** the editor calls `POST /alerts` for a widget that exists, one that does not, and one that is not alertable
- **THEN** all three answers are `403` `forbidden`

#### Scenario: Run and test on a job whose creator lost access

- **GIVEN** a report on a restricted dashboard, created by an editor whose `edit` grant was then deleted (the job is not yet paused), and a second editor with `edit` on the dashboard
- **WHEN** the second editor calls `POST /reports/{id}/run` and then `POST /reports/{id}/test`
- **THEN** Run now answers `200` with the data, only to the caller, with one `manual` run, no state change and nothing queued; Test answers `409` `access_lost` with the fixed sentence, nothing is sent, and no audit entry of a send exists; and a caller without a level on the dashboard gets `404` `report_not_found` for both

#### Scenario: The scheduler alone uses the claim check

- **GIVEN** the same report
- **WHEN** the fire is claimed
- **THEN** the job is paused with `access_lost`, and the routes' own check of `edit` on the dashboard was never the claim's

#### Scenario: The paused view

- **GIVEN** a job paused for `access_lost`
- **WHEN** it is read by an editor with `edit`
- **THEN** it shows `enabled: false`, `disabledReason: "access_lost"`, the `nextRunAt` it had, the state and `lastValue` it had, and `createdBy` with `kind` and `label` only

#### Scenario: Only restricted dashboards are checked

- **GIVEN** a report created by an `editor` token on an open dashboard, and the token's stored role then set to `viewer` with SQL
- **WHEN** the next fire is claimed
- **THEN** the report runs; after the dashboard is set to restricted with no grant for the token, the next claim pauses it

#### Scenario: A NULL stored role

- **GIVEN** a job created by a person with `created_by_role` NULL, on a restricted dashboard that the person owns
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: A token ignores the stored role

- **GIVEN** a job created by an `editor` token that owns a restricted dashboard, with `created_by_role` NULL
- **WHEN** the next fire is claimed
- **THEN** the job runs, because the token's `api_tokens.role` is `editor`

#### Scenario: An unknown creator kind fails closed

- **GIVEN** a job whose `created_by_kind` is NULL (or `job`) on a restricted dashboard
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: A non-admin change does not refresh the stamp

- **GIVEN** a job created by an editor who was later added to the group `finance`, with an `edit` grant for `finance`
- **WHEN** another editor with `edit` changes the job's name with `PATCH`, and the claim then runs
- **THEN** `created_by_groups` and `created_by_role` are as they were, and the job is paused

#### Scenario: Resuming

- **GIVEN** a job paused for `access_lost`, whose creator is still unauthorized
- **WHEN** an editor with `edit` sends `PATCH` `{ "enabled": true }`, the next claim runs, and an admin then sends `PATCH` `{ "enabled": true }`
- **THEN** the first resume is `200` and the claim pauses the job again with one new entry; after the admin's `PATCH` the stored creator, groups and role are the admin's and the next claim runs the job

#### Scenario: A grant changed after the claim

- **GIVEN** a claimed fire that has passed the check
- **WHEN** the grant of the creator is deleted before the query runs
- **THEN** that fire runs; the next claim pauses the job

### Requirement: Groups travel with the actor

`Actor` SHALL carry `groups` for a person of the identity provider: the values of `OIDC_GROUP_CLAIM` (default: the name of `OIDC_ROLE_CLAIM`), each at most 100 characters, at most 32, deduplicated and sorted, kept as a deterministic prefix of that sorted list while their JSON is at most 2 400 bytes (the sealed cookie is about 4/3 of its JSON, `auth/seal.ts`); the rest SHALL be dropped and logged once as the counts kept and dropped. The session cookie SHALL hold them inside the sealed value and SHALL stay under 4 096 bytes with its attributes; a bearer JWT SHALL give them from its claim on each request. API tokens and the static token have none. A deleted grant SHALL take effect on the next request; a change of group membership at the provider SHALL take effect at the next sign-in, as the role does. A person who signs in or presents a bearer JWT (at most once in 10 minutes per id) SHALL be recorded in `people` with the display label, role and groups, cut at the first `@` whichever claim it came from (`name`, `preferred_username` or `email`), and `GET /api/v1/people?q=` SHALL list at most 20 of them to an `editor` or above.

#### Scenario: A group grant reaches a signed-in person

- **GIVEN** an `edit` grant on a dashboard for the group `finance` and a person whose token carries it
- **WHEN** the person signs in and saves the dashboard
- **THEN** the save is accepted; a person without the group gets `404` on the same call

#### Scenario: A very large claim

- **WHEN** a person signs in with 200 groups of 100 characters
- **THEN** the sign-in succeeds, a prefix of the sorted groups within 2 400 bytes is kept, one warning with the counts is logged and the cookie, attributes included, is under 4 096 bytes

#### Scenario: No email in any label

- **WHEN** three people sign in whose `name`, `preferred_username` and `email` claim respectively is an address, and `GET /people?q=`, the session label, the audit and a grant list are read
- **THEN** every label is the part before the first `@` (`user` when that is empty), whichever claim was picked

### Requirement: Migration changes nothing that is visible

The migration (`0017_resource_access.sql`) SHALL add the columns and tables of this change with every existing dashboard and source `open`, SHALL backfill the dashboard owner as `owner_id` and `owner_kind` together (both NULL when the actor of version 1 is missing or of a kind other than `user`, `token`, `static`), SHALL check the grant levels (`dashboard_grants.level` in `view`, `edit`, `manage`; `source_grants.level` in `use`), SHALL add to `jobs` the columns `created_by_groups` (`text[] NOT NULL DEFAULT '{}'`) and `created_by_role` (`text`, nullable, no default, so a job that existed before the migration has NULL), SHALL extend the audit kinds, and SHALL change no answer of any route for any account until a resource is restricted. `RESOURCE_ACCESS_DEFAULT` (`open` or `restricted`, default `open`; anything else a configuration error naming the variable) SHALL set the mode of resources created afterwards. A dashboard created restricted SHALL have its creator as owner. The fixture of the store before the migration SHALL exist in the same pull request as the migration: `packages/backend/test/fixtures/upgrade/store-0016-v2.sql` (a pure `pg_dump` of the store at `0016`, dashboards at version 2, test values only) with its paragraph "Generation `0016-v2`" in `packages/backend/test/fixtures/upgrade/README.md`, and `packages/backend/test/upgrade-0016.integration.test.ts`, which restores it. `upgrade-fixture.test.ts` (`missingFixture`) fails without the fixture. The test SHALL insert the rows that the dump does not hold (a job, a dashboard whose first version has an actor, for the owner backfill, a dashboard whose first version has an actor of an unknown kind, and a job with a NULL creator) itself, so the dump stays a pure `pg_dump`.

#### Scenario: An upgrade

- **GIVEN** a store at the previous schema with 3 sources and 12 dashboards, and the existing viewer, editor, admin and token accounts
- **WHEN** the service starts on the new schema and each account lists dashboards and sources and runs a widget
- **THEN** every list and answer equals the one before the upgrade, and every dashboard and source is `open`

#### Scenario: Restricted by default

- **GIVEN** `RESOURCE_ACCESS_DEFAULT=restricted`
- **WHEN** an editor creates a dashboard
- **THEN** it is restricted, the editor is its owner and other editors do not see it

#### Scenario: A wrong value

- **WHEN** the service starts with `RESOURCE_ACCESS_DEFAULT=private`
- **THEN** it exits with a configuration error that names the variable

#### Scenario: The upgrade fixture

- **WHEN** `upgrade-0016.integration.test.ts` restores `store-0016-v2.sql`, inserts a job, a dashboard with an actor on version 1 and a job with no creator, and runs `paneloom migrate`
- **THEN** every dashboard and source is `open`, `owner_id` and `owner_kind` are the actor of version 1 where there was one of a known kind and NULL otherwise, the inserted jobs have `created_by_groups` equal to `{}` and `created_by_role` NULL, and `upgrade-fixture.test.ts` passes

### Requirement: The route table is complete

Every registered route that has an `:id` SHALL have a row in a table of needs (the level on the dashboard, on the source, or on the job's dashboard, and whether `use` is also needed), and a test SHALL fail when one is missing, in the way the permission table's test does. The row of `POST /dashboards/{id}/source` SHALL be: `edit` on the dashboard, and `use` on the source the dashboard leaves and on the source it goes to (`dashboards-api`, "A source change keeps the conversation"). The access lookups SHALL take the actor and the need as required arguments.

#### Scenario: A new route

- **WHEN** a route with `:id` is registered without a row in the table of needs
- **THEN** the completeness test fails

#### Scenario: The source route has its row

- **WHEN** the table of needs is read
- **THEN** `POST /dashboards/{id}/source` is in it with `edit` on the dashboard and `use` on both sources, and a person with `view` only on the dashboard, or without `use` on either source, is refused

### Requirement: A job's creator is checked live

The claim, the recheck inside a slot and Test SHALL use one function for the creator's level. It replaces, in "Jobs are re-authorized at every claim" and "Groups travel with the actor", the words "restricted dashboards only", the open-dashboard sentence, and the person's stored role and groups. The pause, `access_lost`, the audit entry and the view are unchanged.

#### Scenario: Marker

- **WHEN** the three callers are read
- **THEN** they call the same function

### Requirement: The creator's role and groups are read from the store

For a creator of kind `user` the role ceiling and the groups SHALL be read at the check from `people` (`role` and a new `groups text[] NOT NULL DEFAULT '{}'`, written with the label at each sign-in and each recorded bearer JWT). A creator with no `people` row, or a NULL role, SHALL fail closed. `created_by_role` and `created_by_groups` stay in the row, are still written at creation and by an admin takeover, and are no longer read for a person. Tokens and `static` are as before.

#### Scenario: Demoted at the provider

- **GIVEN** a report made by a person who was an `editor`, then signs in as `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`, nothing is sent, and one `job` audit entry exists

#### Scenario: Group removed

- **GIVEN** a job whose creator holds `edit` only through a grant to the group `finance`, and signs in without that group
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: No person row

- **GIVEN** a job whose creator's `people` row was deleted with SQL
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

### Requirement: A failed write of the person refuses the sign-in

The sign-in SHALL write the person's role and groups to `people` before the session is made; if that write fails, the sign-in SHALL be refused (`oidc_failed`, no session row, no cookie), because the job check reads them.

#### Scenario: The write fails

- **WHEN** the write of the person fails at the callback
- **THEN** the person is sent to `/?notice=oidc_failed` and no `sessions` row exists

### Requirement: Open dashboards are checked too

At each claim the creator of a job SHALL hold `edit` or more on its dashboard whether the dashboard is `open` or `restricted`: on an `open` dashboard that is the role `editor` or `admin`. A job whose creator fails this SHALL be paused as above.

#### Scenario: Demoted on an open dashboard

- **GIVEN** a report on an `open` dashboard, whose creator's `people.role` is set to `viewer`
- **WHEN** the next fire is claimed
- **THEN** the job is paused with `access_lost`

#### Scenario: Still an editor

- **GIVEN** the same report and a creator who is an `editor`
- **WHEN** the next fire is claimed
- **THEN** the report runs

### Requirement: Existing jobs keep running through the upgrade

The migration SHALL, for each person with a NULL `people.role` or no groups, copy `role` and `groups` from the newest job of that creator (`created_by_kind = 'user'`), so a job whose creator has not signed in since the upgrade is not paused by it.

#### Scenario: Backfill

- **GIVEN** a job stamped `editor` and `{finance}` by a person whose `people.role` is NULL
- **WHEN** the migration has run
- **THEN** the person has `role` `editor` and `groups` `{finance}`
