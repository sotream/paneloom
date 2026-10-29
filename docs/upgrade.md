# Upgrade

There is no release yet, so no version is promised: until the first release, `main` is the supported version and every change is listed in [../CHANGELOG.md](../CHANGELOG.md) under "Unreleased". From the first release versions follow semantic versioning, and a breaking change bumps the major version.

## Steps

1. Read the changelog for what changed, and [configuration.md](configuration.md) for new or changed variables.
2. Back up the internal database ([operations.md](operations.md)).
3. Build or pull the new image and pin it by digest.
4. Run `paneloom migrate` with the new image before it takes traffic.
5. Roll out the new image, and watch `/readyz`.

Migrations only go forward. Do not edit one that has been released; a fix is a new migration.

## Rolling back

Roll the image back to the previous digest. If the new version applied a migration, the old image runs against the newer schema: that works only when the migration was additive, which the changelog says. When it was not, restore the backup from step 2. Never edit migration history by hand.

## Dashboards

A stored dashboard carries a `version` of the dashboard description (today `1`). When a later release changes the description in a breaking way, it ships a migration for stored dashboards (`migrateDashboard` in `@paneloom/catalog`), and the changelog says so. Dashboard history (versions and undo) is kept in the database and survives upgrades.
