## MODIFIED Requirements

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
