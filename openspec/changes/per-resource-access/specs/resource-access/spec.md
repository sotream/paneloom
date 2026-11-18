## ADDED Requirements

### Requirement: Resources are open or restricted and carry grants

`dashboards` and `sources` SHALL each have `access`, `open` or `restricted`, default `open`. A grant SHALL name a principal (`user` by actor id, `group` by the exact claim value, `token` by API token id) and a level: `view`, `edit` or `manage` on a dashboard, `use` on a source. Dashboard grants and source grants SHALL be stored separately, each row deleted with its resource. A principal's level on a resource SHALL be the highest of its own grant and the grants of its groups. A dashboard SHALL have an `owner_id` (the actor that created it; backfilled from the actor of its first version, null when there is none). The role of the request SHALL stay the ceiling: an actor is allowed when the role meets the minimum of the route in the permission table (`roles`) **and** the resource is `open`, or the actor is an `admin`, or the actor's level is at least the level the route needs. On an `open` dashboard the level is `view` for `viewer`, `edit` for `editor`; the owner has `manage` on theirs while their role is `editor` or above; on a `restricted` one it is the lower of the grant and the role (a `viewer` is never above `view`). The static token and an `admin` of any kind SHALL see every resource.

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

A level on a dashboard SHALL be enough to read it, its versions and its chat thread (`view`), and to run, export and copy its widgets (`view`), whether or not the caller can see its source. Every route that reads the source's schema or sends it to a model SHALL need `use` on the source in addition to its dashboard level: `POST /generate`, `POST /dashboards/{id}/widgets/{widgetId}/edit`, `POST /dashboards/{id}/chat`, `PUT /dashboards/{id}`, `POST /dashboards/{id}/revert`, `POST /dashboards`, a change of source, `GET /sources/{id}`, `GET /sources/{id}/schema` and `GET /sources/{id}/suggestions`; without it these answer `404` `source_not_found`. `POST .../copy` without `use` SHALL list only the schema lines of the tables the widget's query uses (its base table and its joins), and never a relation of another table. `executeWidget` SHALL accept only a dashboard that the access lookup returned. The hidden-column rules, the cost guard, the row cap and the budgets SHALL be unchanged.

#### Scenario: A viewer runs a dashboard over a hidden source

- **GIVEN** a viewer with a `view` grant on a restricted dashboard and no grant on its source
- **WHEN** the viewer runs and exports a widget, and requests `GET /sources/{sourceId}`, `GET /sources/{sourceId}/schema` and `GET /sources/{sourceId}/suggestions`
- **THEN** the run and the export are `200` and the three source routes are `404` `source_not_found`

#### Scenario: An editor without the source cannot change the dashboard

- **GIVEN** an editor with an `edit` grant on the dashboard and no `use` on its source
- **WHEN** the editor calls `PUT /dashboards/{id}`, `POST /dashboards/{id}/chat` and `POST /dashboards/{id}/widgets/{w}/edit`
- **THEN** each is `404` `source_not_found` and no model call or validation against the source happens

#### Scenario: Copy for AI is cut

- **GIVEN** a source with tables `orders`, `customers` and `salaries`, a widget over `orders` joined to `customers`, and a caller without `use`
- **WHEN** the caller copies the widget for AI
- **THEN** the schema lines name `orders` and `customers` only

### Requirement: Who may grant and revoke

A grant SHALL be created, changed or revoked by a caller who has `manage` on the dashboard and the role `editor` or above, or by an `admin`; on a source only by an `admin`. A caller SHALL NOT grant a level above their own, change their own grant, or revoke the owner, whose access is not a grant row. `PATCH /dashboards/{id}/access` with `{ "mode": "open" | "restricted" }` SHALL need `manage`; the same on a source needs `admin`. A body with any other key or value SHALL be `400`. A grant to a principal that already has one SHALL change its level (`200`), not add a row. A grant or a change of mode SHALL write an `access` audit entry (`audit-log`) in the same transaction.

#### Scenario: A viewer cannot manage

- **GIVEN** a viewer holding `manage` through a grant
- **WHEN** the viewer calls `POST /dashboards/{id}/grants`
- **THEN** the answer is `403` `forbidden` from the permission table

#### Scenario: No grant above one's own

- **GIVEN** an editor with `edit` on a dashboard
- **WHEN** the editor posts a grant of `manage`, and a grant of `view` to a colleague
- **THEN** the first is `403` `forbidden` and the second is `201`

#### Scenario: The owner of an open dashboard restricts it

- **GIVEN** an editor who created a dashboard and no grant row
- **WHEN** the editor calls `PATCH /dashboards/{id}/access` with `restricted`
- **THEN** the answer is `200`, the editor still reads and edits it, and other editors get `404` for it

#### Scenario: Source grants are admin only

- **WHEN** an editor calls `POST /sources/{id}/grants` for a source they can see
- **THEN** the answer is `403` `forbidden`

### Requirement: Jobs keep the grants that allowed them

Creating or changing an alert or a report SHALL need the role `editor` and `edit` on its dashboard; it SHALL NOT need `use` on the source. The job row SHALL record `authorized_by` (`admin`, `owner`, or the id of the grant row that gave its creator `edit`). Listing, reading, running, testing and changing a job SHALL need `edit` on its dashboard; a job on a dashboard the caller cannot see SHALL be absent from lists and `404` by id. At each claim the scheduler SHALL pause a job (`disabled_reason` `access_lost`) when its dashboard is `restricted`, its `authorized_by` is a grant row that no longer exists and its creator is not the owner; it SHALL run nothing and send nothing for it, and SHALL write one `job` audit entry. A job SHALL still run as its service actor, through `executeWidget`, with every check of a person's run, and only for its own dashboard. A `PATCH` by an admin SHALL restamp `authorized_by` as `admin`.

#### Scenario: The grant is revoked

- **GIVEN** an editor with an `edit` grant who created a report on a restricted dashboard, and the grant then deleted
- **WHEN** the report's next fire is claimed
- **THEN** the job is paused with `access_lost`, no query ran, no message was queued, and one `job` audit entry exists

#### Scenario: An owner's job survives a grant change

- **GIVEN** a report created by the owner of a dashboard
- **WHEN** the dashboard is restricted and its grants are all removed
- **THEN** the next fire runs

#### Scenario: A job on a hidden dashboard

- **GIVEN** an editor with no grant on a restricted dashboard that has an alert
- **WHEN** the editor lists alerts and calls `GET`, `PATCH`, `POST .../run` on it
- **THEN** the list omits it and the calls are `404` `alert_not_found`

#### Scenario: A viewer's grant is not enough to send data out

- **GIVEN** an editor with a `view` grant on a dashboard
- **WHEN** the editor calls `POST /alerts` for one of its widgets
- **THEN** the answer is `403` `forbidden`

### Requirement: Groups travel with the actor

`Actor` SHALL carry `groups` for a person of the identity provider: the values of `OIDC_GROUP_CLAIM` (default: the name of `OIDC_ROLE_CLAIM`), each at most 100 characters, at most 32, deduplicated and sorted; a longer list SHALL be cut and logged once as a count. The session cookie SHALL hold them inside the sealed value and SHALL stay under 4 096 bytes; a bearer JWT SHALL give them from its claim on each request. API tokens and the static token have none. A deleted grant SHALL take effect on the next request; a change of group membership at the provider SHALL take effect at the next sign-in, as the role does. A person who signs in or presents a bearer JWT (at most once in 10 minutes per id) SHALL be recorded in `people` with the display label and no email address, and `GET /api/v1/people?q=` SHALL list at most 20 of them to an `editor` or above.

#### Scenario: A group grant reaches a signed-in person

- **GIVEN** an `edit` grant on a dashboard for the group `finance` and a person whose token carries it
- **WHEN** the person signs in and saves the dashboard
- **THEN** the save is accepted; a person without the group gets `404` on the same call

#### Scenario: A very large claim

- **WHEN** a person signs in with 200 groups of 100 characters
- **THEN** the sign-in succeeds, 32 sorted groups are kept, one warning with the count is logged and the cookie is under 4 096 bytes

#### Scenario: No email

- **WHEN** a person whose `preferred_username` is an address signs in and `GET /people?q=` is called
- **THEN** the label has the part before `@` only

### Requirement: Migration changes nothing that is visible

The migration SHALL add the columns and tables of this change with every existing dashboard and source `open`, SHALL extend the audit kinds, and SHALL change no answer of any route for any account until a resource is restricted. `RESOURCE_ACCESS_DEFAULT` (`open` or `restricted`, default `open`; anything else a configuration error naming the variable) SHALL set the mode of resources created afterwards. A dashboard created restricted SHALL have its creator as owner.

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

### Requirement: The route table is complete

Every registered route that has an `:id` SHALL have a row in a table of needs (the level on the dashboard, on the source, or on the job's dashboard, and whether `use` is also needed), and a test SHALL fail when one is missing, in the way the permission table's test does. The access lookups SHALL take the actor and the need as required arguments.

#### Scenario: A new route

- **WHEN** a route with `:id` is registered without a row in the table of needs
- **THEN** the completeness test fails
