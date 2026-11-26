## MODIFIED Requirements

### Requirement: Jobs are re-authorized at every claim

Creating or changing an alert or a report SHALL need the role `editor` and `edit` on its dashboard; it SHALL NOT need `use` on the source. The check of the level SHALL come before `widget_not_found`, `not_alertable`, any configuration issue and the `JOBS_MAX` count, so a caller with `view` gets `403` `forbidden` and learns nothing of the widgets. The job row SHALL keep its creator as today (`created_by_id`, `created_by_kind`, `created_by_label`) and SHALL add `created_by_groups` (`text[] NOT NULL DEFAULT '{}'`) and `created_by_role` (`text`, nullable). Both SHALL be written at creation and by an admin takeover (a `PATCH` by an `admin`, which replaces the stored creator, groups and role with the admin's) and at no other time: a `PATCH` by a caller who is not an admin SHALL NOT rewrite or refresh them, so they stay those of the creator at creation. Listing, reading, changing and deleting a job and listing its runs SHALL need `edit` on its dashboard; a job on a dashboard the caller cannot see SHALL be absent from lists and `404` by id (the lists are in `jobs-api`). Run now and Test (`POST .../run`, `POST .../test`) SHALL be authorized by the CALLER's own row, not by the creator's: the route SHALL load the dashboard with `findDashboard(..., { actor: req.actor, need: "edit" })` and hand the resulting `Authorized` row to `readAlert` and `readReport` (these take that row; they do not load the dashboard through the job dependencies of the scheduler). Run now SHALL keep running as the `job:<id>` actor (`jobActor` in `jobs/run-widget.ts`) through `executeWidget`; its result SHALL go to the caller only, and the only write SHALL be the `manual` row of `job_runs` (`recordManualRun`): no state, no counter, no notice, no delivery. Test SHALL refuse with `409` `access_lost` (the fixed sentence "The creator of this job no longer has access to its dashboard.") when the creator's live level, computed as at a claim, fails the claim rule below; the refusal SHALL come before any query, send nothing and write no audit entry of a send. Only the scheduler's claim SHALL use the claim check, through the `loadDashboard` of the scheduler's handlers in `jobs/handlers.ts`; the routes SHALL NOT use it. At each claim, when the job's dashboard is `restricted`, the scheduler SHALL compute the creator's live level as the lower of the role ceiling and the access level, and SHALL require `edit` or more. The check SHALL apply on restricted dashboards only; a job on an `open` dashboard SHALL run as today (and SHALL be checked the same way once the dashboard is restricted). The role ceiling SHALL depend on the creator's kind: `static` is `admin`; `token` is the token's `api_tokens.role` read at the claim (with the revoked and expired checks as today), and its `created_by_role` is ignored; `user` is the stored `created_by_role`, where NULL counts as below `editor`; any other kind, a NULL kind and the kind `job` SHALL fail closed (the job is paused). The ceiling SHALL be `editor` or above. The access level is `manage` for the owner of the dashboard, else a grant of `edit` or `manage` to the creator's id or to one of the stored groups; an admin role needs none. The creator's role is re-checked for a person only through `created_by_role`, which is as old as the creation or the last admin takeover. When the check fails the scheduler SHALL pause the job, run nothing, send nothing and write one `job` audit entry (`audit-log`, "A paused job is recorded"). The pause SHALL set `enabled` to false and `disabled_reason` to `access_lost` (the `^[a-z_]{1,40}$` check of `0016_alerts_reports.sql` admits it) and leave `next_run_at`, the state, the counters, `last_value`, `last_checked_at` and `last_error_class` untouched; the job's view SHALL show `enabled: false`, `disabledReason: "access_lost"`, `nextRunAt` as kept, the state fields as before, and `createdBy` as `{ kind, label }` only. A job paused for `access_lost` MAY be resumed by `PATCH` `enabled: true` by a caller with `edit`; the next claim SHALL pause it again while the creator is still unauthorized, and only an admin `PATCH` (which restamps the creator) SHALL make the resume last. The check happens at the claim: a grant, a level or an `owner_id` changed between the claim and the fire SHALL NOT be rechecked (accepted, and stated in `docs/security.md`). No route changes the role of an API token and none is added; a test that demotes a token SHALL do it with SQL on `api_tokens`, and SHALL restrict the dashboard first, because on an open dashboard the check does not apply. The gaps that remain are stated: a person who leaves a group or is demoted at the identity provider is not seen by the claim (the groups and role on the job are those of their sign-in at creation or at the last admin takeover), so a job created through a group grant keeps running until the grant is deleted or lowered, or an admin pauses or takes over the job.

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
- **THEN** the job is paused with `access_lost`; on an open dashboard it runs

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

### Requirement: Migration changes nothing that is visible

The migration (`0017_resource_access.sql`) SHALL add the columns and tables of this change with every existing dashboard and source `open`, SHALL add to `jobs` the columns `created_by_groups` (`text[] NOT NULL DEFAULT '{}'`) and `created_by_role` (`text`, nullable, no default, so a job that existed before the migration has NULL), SHALL extend the audit kinds, and SHALL change no answer of any route for any account until a resource is restricted. `RESOURCE_ACCESS_DEFAULT` (`open` or `restricted`, default `open`; anything else a configuration error naming the variable) SHALL set the mode of resources created afterwards. A dashboard created restricted SHALL have its creator as owner. The fixture of the store before the migration SHALL exist in the same pull request as the migration: `packages/backend/test/fixtures/upgrade/store-0016-v2.sql` (a pure `pg_dump` of the store at `0016`, dashboards at version 2, test values only) with its paragraph "Generation `0016-v2`" in `packages/backend/test/fixtures/upgrade/README.md`, and `packages/backend/test/upgrade-0016.integration.test.ts`, which restores it. `upgrade-fixture.test.ts` (`missingFixture`) fails without the fixture. The test SHALL insert the rows that the dump does not hold (a job, a dashboard whose first version has an actor, for the owner backfill, and a job with a NULL creator) itself, so the dump stays a pure `pg_dump`.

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
- **THEN** every dashboard and source is `open`, `owner_id` is the actor of version 1 where there was one and NULL otherwise, the inserted jobs have `created_by_groups` equal to `{}` and `created_by_role` NULL, and `upgrade-fixture.test.ts` passes
