# Upgrade

There is no release yet, so no version is promised: until the first release, `main` is the supported version and every change is listed in [../CHANGELOG.md](../CHANGELOG.md) under "Unreleased". From the first release versions follow semantic versioning, and a breaking change bumps the major version.

## Steps

1. Read the changelog for what changed, and [configuration.md](configuration.md) for new or changed variables.
2. Back up the internal database ([operations.md](operations.md)).
3. Build or pull the new image and pin it by digest.
4. Run `paneloom migrate` with the new image before it takes traffic.
5. Roll out the new image, and watch `/readyz`.

Migrations only go forward. Do not edit one that has been released; a fix is a new migration.

## Behaviour changes to know about

- **Token expiry.** A script that creates API tokens with `POST /api/v1/tokens` and sends no `expiresInDays` now gets a token that expires in 90 days (it was: never). Send `neverExpires: true` for a token without expiry. Tokens that exist keep their expiry.
- **One sign-in again.** Under an `https` `PUBLIC_URL` the session cookie is renamed `__Host-paneloom_session` (and the sign-in cookie `__Secure-paneloom_login`). The browser's old cookie is ignored, so everyone signs in once after the upgrade; the old session rows expire on their own.

## The PostgreSQL major of the Compose store

The Compose quick start runs its own PostgreSQL, now 19 (it was 18). The volume holds one directory per major, so a 19 server
cannot read an 18 cluster, and the stack refuses to start on such a volume instead of starting empty. Existing Compose
installs run `scripts/upgrade-store.sh` once (it needs Docker Engine 26 or newer; backup, new cluster, restore, row counts); the steps, both rollbacks and
the cleanup are in [../deploy/README.md](../deploy/README.md), "Upgrading the store from PostgreSQL 18 to 19".
Kubernetes, ECS and any external store are not affected (any PostgreSQL from 16 up keeps working), and neither are the user
data sources. A new store major always comes through its own change and upgrade path.

## Rolling back

The way back that is tested is the restore of the backup taken before the upgrade (step 2): the restore test (`scripts/restore-test.sh`, CI job `restore`, see [operations.md](operations.md)) proves that a dump comes back into a new database and is served. Restore into a new database and point `DATABASE_URL` at it; do not restore over the live one.

Do not roll back without the backup after a joined dashboard was saved. A dashboard with `joins` or a `table` on a field is still version 2, but an older release does not know those keys and its strict structure check refuses them, so that dashboard can no longer be validated or saved there until it is restored from the backup or the joins are removed by hand. Dashboards without joins are untouched by a rollback.

Migration `0016_alerts_reports.sql` (alerts, reports and webhook destinations) is additive: it creates the tables `jobs`, `job_runs`, `job_webhooks`, `deliveries` and `webhook_destinations` and changes one existing thing, the check on `audit.kind` (it briefly locks the small `audit` table), so replicas of the previous version keep running while it is applied and while the new image rolls out; they do not touch the new tables or write the new audit kinds. After it, the scheduler of the new image starts and claims nothing until a job exists. Review the new variables in [configuration.md](configuration.md) (`SMTP_*`, `WEBHOOK_*`, `NOTIFY_*`, `SCHEDULER_*`, `JOBS_*`, `RATE_LIMIT_JOB_ACTIONS`); none is required, and email and webhooks stay off until they are set. Set `SOURCE_QUERY_BUDGET` before you create alerts ([operations.md](operations.md)).

Migration `0017_resource_access.sql` (per-resource access) is additive too: it adds columns with defaults and the tables `dashboard_grants`, `source_grants` and `people`, and changes the check on `audit.kind` again. **Everything stays `open`**: after the upgrade every dashboard and source is visible to every account whose role allows the verb, as before, and nothing is hidden until someone restricts it. Dashboards get an owner from the actor of their first version (none when it is unknown). The upgrade test restores the store of the previous version and checks that every row is `open` and every list and answer is unchanged (`packages/backend/test/upgrade-0016.integration.test.ts`). To restrict something afterwards: (1) sign in as an admin; (2) grant the people, groups or tokens who must keep access (`POST /api/v1/dashboards/{id}/grants`, and for a source `POST /api/v1/sources/{id}/grants` with level `use`); (3) check who can see it (`GET .../grants`); (4) set the mode (`PATCH /api/v1/dashboards/{id}/access` with `{ "mode": "restricted" }`, or the source's, which answers `409 dashboards_open` with the dashboards and the alerts and reports that would pause, unless you send `restrictDashboards: true`). Grants of groups use the exact value of the `OIDC_GROUP_CLAIM` claim. Set `RESOURCE_ACCESS_DEFAULT=restricted` only when you want every new dashboard and source to start restricted ([configuration.md](configuration.md)). Alerts and reports on a dashboard that you restrict are re-checked at their next claim and pause (`access_lost`) when their creator would no longer have `edit`. See [api.md](api.md) and [security.md](security.md).

Rolling the image back to the previous digest is not tested: no test runs an older image against a newer schema. It is safe only when the changelog says the migration was additive. When it was not, restore the backup. Never edit migration history by hand.

## Rolling back past the sealed-value format

This release is not "additive" for a rollback. After the first `v2.` value is written (any source or webhook destination saved, or `paneloom rekey`), an older image cannot read that value. This includes old replicas during a rolling update to this release: a `v2.` value written by a new replica is unreadable to an old one until it is replaced. Rolling back past this release means restoring the backup taken before the upgrade, not only the previous image.

## Rotating the key

`SECRET_KEY` is changed with `SECRET_KEY_PREVIOUS` and `paneloom rekey`, not by swapping the value: the steps are in [operations.md](operations.md), "Rotating `SECRET_KEY`". Stored values written by an earlier release (`v1.`) stay readable with no migration; they become `v2.` at the first `rekey`, or when a source or a webhook destination is saved again.

## What the upgrade test proves

`packages/backend/test/upgrade.integration.test.ts` (run by the CI job `integration`) restores a dump of a store written by the previous version (`packages/backend/test/fixtures/upgrade/`), runs `paneloom migrate` with the current build and checks that the old migrations keep their checksums and the newer ones are applied, that the service becomes ready, that a version 1 dashboard reads as version 2 and every widget runs, that each stored version row stays byte for byte as it was, and that a save and a revert write version 2 rows without touching the old ones. This test is what backs the statement that migrations only go forward. A change that adds a migration or a dashboard version must come with a new fixture generation made by the code before the change; a test fails until it does.

`packages/backend/test/rekey.integration.test.ts` restores the newest fixture, adds a `v1.` webhook destination to its `v1.` source, checks both open with the current build and that `paneloom rekey` turns them into `v2.` and they still open.

## Dashboards

A stored dashboard carries a `version` of the dashboard description (today `2`). When a release changes the description in a breaking way, it ships a migration for stored dashboards (`migrateDashboard` in `@paneloom/catalog`), and the changelog says so. The backend migrates a stored document when it reads it and never rewrites the row. Dashboard history (versions and undo) is kept in the database and survives upgrades.
