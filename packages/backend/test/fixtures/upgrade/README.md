# Upgrade fixture: a store written by the previous version

The applied-version lists asserted after a migrate (and the migration counts) are derived from `packages/backend/migrations/` by `migrationVersions()` in `packages/backend/test/helpers.ts`; a new migration needs no test edit. Only the list a fixture starts with is written out.

`store-0004-v1.sql` is a plain SQL dump (`pg_dump --no-owner --no-privileges --column-inserts`, PostgreSQL 16.9) of an internal store written by the code before dashboard version 2 and before migration `0005`.

| | |
| --- | --- |
| Generation | `0004-v1`: migrations up to `0004_access`, dashboards at version 1 |
| Made from | commit `77082b6b470975824feeb7b8ea816c82d1276e60` (the parent of `4f5c547`, "BarChart and DataTable contract, dashboard version 2") |
| Rows | one source `crm` (credential encrypted with the test `SECRET_KEY` `0123456789abcdef` repeated 4 times, bound to the row id), one dashboard with three stored versions, all `version: 1` documents (KpiCard, LineChart, BarChart with `variant` and a pinned `/props/title`, DataTable with `pageSize`), one audit entry (a widget run), settings |
| Values | test values only (`reader-test-only`, the integration token); no real credential |

The source URL in the dump points at a throwaway database that no longer exists. The test writes a new encrypted URL for the source row after the restore; nothing else is changed.

## Generation `0005-v2`

`store-0005-v2.sql` is the store written by the code before migration `0006` (settings `category_values`), with the dashboard at version 2: migrations up to `0005_version_request`, one source `crm`, one dashboard with three stored versions (the version 2 `crm-overview` fixture of the catalog, a pinned `/props/title`, saves and one run), settings. Made from commit `6a1b3de37055518507a7049c0be0961abd16e0e6` with the same commands as below (`make-fixture.mjs` given the version 2 dashboard `packages/catalog/fixtures/v2/crm-overview.json`), dumped with PostgreSQL 17.11's `pg_dump`; the lines that PostgreSQL 16 does not know (`SET transaction_timeout`) and the psql-only `\restrict` and `\unrestrict` lines were removed so that one client can run the file. Test values only (`reader-test-only`). It is restored by `packages/backend/test/upgrade-0005.integration.test.ts`.

## Generation `0006-v2`

`store-0006-v2.sql` is the store written by the code before migration `0007` (`dashboard_versions.change`): migrations up to `0006_category_values`, the same rows as `0005-v2`, dashboards at version 2. It was made by restoring `store-0005-v2.sql` into a throwaway PostgreSQL 17.11 database, applying migration `0006` with the built code of commit `be9dfd5` (`paneloom-backend migrate`) and dumping it with the same `pg_dump` options and clean-up as `0005-v2` (no row was written through the API, the migration is the only change). Test values only. It is restored by `packages/backend/test/upgrade-0006.integration.test.ts`.

## Generation `0007-v2`

`store-0007-v2.sql` is the store written by the code before migration `0008` (`dashboard_versions.actor_*`): migrations up to `0007_version_change`, the same rows as `0006-v2`, dashboards at version 2. It was made like `0006-v2`: restoring `store-0006-v2.sql` into a throwaway PostgreSQL 17.11 database, applying migration `0007` with the built code of commit `f77797f` (`paneloom-backend migrate`) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0007.integration.test.ts`.

## Generation `0008-v2`

`store-0008-v2.sql` is the store written by the code before migration `0009` (`sources.currency`): migrations up to `0008_version_actor`, the same rows as `0007-v2`, dashboards at version 2. It was made like `0007-v2`: restoring `store-0007-v2.sql` into a throwaway PostgreSQL 17.11 database, applying migration `0008` with the built code of commit `a3d42a8` (`paneloom-backend migrate`) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0008.integration.test.ts`.

## Generation `0009-v2`

`store-0009-v2.sql` is the store written by the code before migration `0010` (the `audit.kind` check allows `delete`): migrations up to `0009_source_currency`, the same rows as `0008-v2`, dashboards at version 2. It was made like `0008-v2`: restoring `store-0008-v2.sql` into a throwaway PostgreSQL 18.6 database, applying migration `0009` with the built code of commit `cd3545c` (`paneloom-backend migrate`, with `0010` held back) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0009.integration.test.ts`.

## Generation `0010-v2`

`store-0010-v2.sql` is the store written by the code before migration `0011` (table `dashboard_messages`, the `audit.kind` check allows `chat`): migrations up to `0010_audit_delete`, the same rows as `0009-v2`, dashboards at version 2. It was made like `0009-v2`: restoring `store-0009-v2.sql` into a throwaway PostgreSQL 18 database, applying migration `0010` with the built code of commit `008e5ba` (`paneloom-backend migrate`, before `0011` existed) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0010.integration.test.ts`.

## Generation `0011-v2`

`store-0011-v2.sql` is the store written by the code before migration `0012` (`sources.ca_ciphertext` and `sources.role_warnings`): migrations up to `0011_dashboard_messages`, the same rows as `0010-v2`, dashboards at version 2. It was made like `0010-v2`: restoring `store-0010-v2.sql` into a throwaway PostgreSQL 18.6 database, applying migration `0011` with the built code of commit `06b91557bd9d1ee3b2e6269ab123fdbce297965b` (`paneloom-backend migrate`, with `0012` held back) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0011.integration.test.ts`.

## Generation `0012-v2`

`store-0012-v2.sql` is the store written by the code before migration `0013` (the `audit.kind` check allows `replace`): migrations up to `0012_source_ca`, the same rows as `0011-v2`, dashboards at version 2. It was made like `0011-v2`: restoring `store-0011-v2.sql` into a throwaway PostgreSQL 18 database, applying migration `0012` with the built code of `main` at `9b6d2bb` (`paneloom-backend migrate`, with `0013` held back) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0012.integration.test.ts`.

## Generation `0013-v2`

`store-0013-v2.sql` is the store written by the code before migration `0014` (the `audit.kind` check allows `export`): migrations up to `0013_audit_replace`, the same rows as `0012-v2`, dashboards at version 2. It was made like `0012-v2`: restoring `store-0012-v2.sql` into a throwaway PostgreSQL 18 database, applying migration `0013` with the built code of `main` at `d53ef68` (`paneloom-backend migrate`, with `0014` not yet written) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0013.integration.test.ts`.

## Generation `0014-v2`

`store-0014-v2.sql` is the store written by the code before migration `0015` (`sources.type` allows `mysql`, and `sources.flavor`): migrations up to `0014_audit_export`, the same rows as `0013-v2`, dashboards at version 2. It was made like `0013-v2`: restoring `store-0013-v2.sql` into a throwaway PostgreSQL 18.6 database, applying migration `0014` with the built code of `main` at `e3704c4` (`paneloom-backend migrate`, with `0015` held back) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0014.integration.test.ts`.

## Generation `0015-v2`

`store-0015-v2.sql` is the store written by the code before migration `0016` (the tables of jobs, notifications and webhook destinations, and the `audit.kind` check allows `alert`, `report`, `notify` and `job`): migrations up to `0015_source_mysql`, the same rows as `0014-v2`, dashboards at version 2. It was made like `0014-v2`: restoring `store-0014-v2.sql` into a throwaway PostgreSQL 18 database, applying migration `0015` with the built code of `main` at `5cad429` (`paneloom-backend migrate`, with `0016` held back) and dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0015.integration.test.ts`.

## Generation `0016-v2`

`store-0016-v2.sql` is the store written by the code before migration `0017` (per-resource access: `access` and `owner_id`, the grant tables, `people`, the creator columns of `jobs`, and the `audit.kind` check allows `access`): migrations up to `0016_alerts_reports`, the same rows as `0015-v2`, dashboards at version 2. It was made like `0015-v2`: restoring `store-0015-v2.sql` into a throwaway PostgreSQL 18.7 database, applying migration `0016` with the built code of `main` at `7483cbcc06e5beed62464259eba1e8d9941458d7` (`paneloom-backend migrate`, with `0017` not yet written) and dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0016.integration.test.ts`.

## Generation `0017-v2`

`store-0017-v2.sql` is the store written by the code before migration `0018` (`people.role`, the role of a person at the last sign-in): migrations up to `0017_resource_access`, the same rows as `0016-v2`, dashboards at version 2. It was made from the code of commit `ffe236cdc12927bb3532ded2467f7684ed89acf0` (migration `0017` unchanged): restoring `store-0016-v2.sql` into a throwaway PostgreSQL 18.6 database, applying `0017_resource_access.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, the checksum `migrate` writes, then dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0017.integration.test.ts`.

## Generation `0018-v2`

`store-0018-v2.sql` is the store written by the code before migration `0019` (`dashboard_versions.restored_from` and `restored_from_at`): migrations up to `0018_people_role`, the same rows as `0017-v2`, dashboards at version 2. It was made from the code of commit `6cf8bf95` (migration `0018` unchanged): restoring `store-0017-v2.sql` into a throwaway PostgreSQL 18.6 database, applying `0018_people_role.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, the checksum `migrate` writes, then dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0018.integration.test.ts`.

## Make it again

```sh
# 1. the code of that commit, built
mkdir old && git archive 77082b6b470975824feeb7b8ea816c82d1276e60 | tar -x -C old
(cd old && pnpm install --frozen-lockfile && pnpm --filter @paneloom/backend... build)

# 2. a throwaway PostgreSQL 16.9 with a store database and a source database `fx_src`
#    (schema `crm`, table `leads`, role `fx_reader`, as in api-harness.ts)
docker run -d --rm --name paneloom-fixture-pg -e POSTGRES_PASSWORD=pw -p 127.0.0.1:55439:5432 postgres:16.9

# 3. migrate and serve with the old code, write the rows through its API
export DATABASE_URL=postgres://postgres:pw@127.0.0.1:55439/fx_store PORT=58390 \
  AUTH_TOKEN=integration-token-0123456789abcdef \
  SECRET_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef \
  OLLAMA_HOST=http://127.0.0.1:9 OLLAMA_MODEL=m
node old/packages/backend/dist/cli.js migrate
node old/packages/backend/dist/cli.js serve &
node make-fixture.mjs http://127.0.0.1:58390 "$AUTH_TOKEN" \
  postgres://fx_reader:reader-test-only@127.0.0.1:55439/fx_src old/packages/catalog/fixtures/v1/crm-overview.json

# 4. dump, then stop and remove the container
docker exec paneloom-fixture-pg pg_dump -U postgres --no-owner --no-privileges --column-inserts fx_store > store-0004-v1.sql
docker rm -f paneloom-fixture-pg
```

## Generation `0019-v2`

`store-0019-v2.sql` is the store written by the code before migration `0020` (`settings.quality_signals`): migrations up to `0019_version_restored`, the same rows as `0018-v2`, dashboards at version 2. It was made from the code of commit `3673c61e` (migration `0019` unchanged): restoring `store-0018-v2.sql` into a throwaway PostgreSQL 16.16 database, applying `0019_version_restored.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, the checksum `migrate` writes, then dumping it with the same `pg_dump` options (`pg_dump` 16.16) and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0019.integration.test.ts`.

## Generation `0020-v2`

`store-0020-v2.sql` is the store written by the code before migration `0021` (`deliveries.http_status`): migrations up to `0020_quality_signals`, the same rows as `0019-v2`, dashboards at version 2. It was made from the code of commit `e6506693` (migration `0020` unchanged): restoring `store-0019-v2.sql` into a throwaway PostgreSQL 16.16 database, applying `0020_quality_signals.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, the checksum `migrate` writes, then dumping it with the same `pg_dump` options (`pg_dump` 16.16) and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0020.integration.test.ts`.

## Generation `0021-v2`

`store-0021-v2.sql` is the store written by the code before migration `0022` (`sources.table_count`): migrations up to `0021_delivery_http_status`, the same rows as `0020-v2`, dashboards at version 2. It was made from the code at `d8ef9281` (migration `0021` unchanged): restoring `store-0020-v2.sql` into a throwaway PostgreSQL 16.16 database, applying `0021_delivery_http_status.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, the checksum `migrate` writes, then dumping it with the same `pg_dump` options (`pg_dump` 16.16) and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0021.integration.test.ts`.

## Generation `0022-v2`

`store-0022-v2.sql` is the store written by the code before migration `0023` (`audit.reason`): migrations up to `0022_source_table_count`, the same rows as `0021-v2`, dashboards at version 2. It was made from the code at `596f8d5b` (migration `0022` unchanged): restoring `store-0021-v2.sql` into a throwaway PostgreSQL 16.16 database, applying `0022_source_table_count.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, the checksum `migrate` writes, then dumping it with the same `pg_dump` options (`pg_dump` 16.16) and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout` removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0022.integration.test.ts`.

## Generation `0023-v2`

`store-0023-v2.sql` is the store written by the code before migration `0024` (`dashboard_messages.base_version`): migrations up to `0023_audit_reason`, the same rows as `0022-v2`, dashboards at version 2. It was made like `0022-v2`: restoring `store-0022-v2.sql` into a throwaway PostgreSQL 16 database, applying `0023_audit_reason.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, then dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0023.integration.test.ts`.

## Generation `0024-v2`

`store-0024-v2.sql` is the store written by the code before migration `0025` (the `audit.kind` check allows `settings`): migrations up to `0024_message_base_version`, the same rows as `0023-v2`, dashboards at version 2. It was made like `0023-v2`: restoring `store-0023-v2.sql` into a throwaway PostgreSQL 16 database, applying `0024_message_base_version.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, then dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0024.integration.test.ts`.

## Generation `0025-v2`

`store-0025-v2.sql` is the store written by the code before migration `0026` (`dashboards.chat_from_seq`): migrations up to `0025_audit_settings`, the same rows as `0024-v2`, dashboards at version 2. It was made like `0024-v2`: restoring `store-0024-v2.sql` into a throwaway PostgreSQL 16 database, applying `0025_audit_settings.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, then dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0025.integration.test.ts`.

## Generation `0026-v2`

`store-0026-v2.sql` is the store written by the code before migration `0027` (`dashboards.layout_revision`): migrations up to `0026_chat_cut`, the same rows as `0025-v2`, dashboards at version 2. It was made like `0025-v2`, from the code at `35c0b11b` (migration `0026` unchanged): restoring `store-0025-v2.sql` into a throwaway PostgreSQL 16.16 database, applying `0026_chat_cut.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, then dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0026.integration.test.ts`.

## Generation `0027-v2`

`store-0027-v2.sql` is the store written by the code before migration `0028` (the table `value_rules`, and the `dashboard_messages.outcome` and `dashboard_versions.reason` checks allow `propose_merge`, `merged` and `merge`): migrations up to `0027_layout_revision`, the same rows as `0026-v2`, dashboards at version 2. It was made like `0026-v2`: restoring `store-0026-v2.sql` into a throwaway PostgreSQL 16 database, applying `0027_layout_revision.sql` with the built code of `main` at `68f112d6` (`paneloom-backend migrate`, before `0028` existed) and dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0027.integration.test.ts`.

## Generation `0028-v2`

`store-0028-v2.sql` is the store written by the code before migration `0029` (`settings.rp_logout`): migrations up to `0028_value_rules`, the same rows as `0027-v2`, dashboards at version 2. It was made like `0027-v2`: restoring `store-0027-v2.sql` into a throwaway PostgreSQL 16 database, applying `0028_value_rules.sql` with the built code of `main` at `d45f3a9f` (`migrate`, given only migrations 0001 to 0028) and dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0028.integration.test.ts`.

## Generation `0029-v2`

`store-0029-v2.sql` is the store written by the code before migration `0030` (the table `sessions` and the column `people.groups`): migrations up to `0029_rp_logout`, the same rows as `0028-v2`, dashboards at version 2. It was made like `0028-v2`: restoring `store-0028-v2.sql` into a throwaway PostgreSQL 16 database, applying `0029_rp_logout.sql` with the built code of this branch (`migrate`, given only migrations 0001 to 0029) and dumping it with the same `pg_dump` options (`--no-owner --no-privileges --column-inserts`) and clean-up (the psql-only `\restrict` lines removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0029.integration.test.ts`.

## Generation `0030-v2`

`store-0030-v2.sql` is the store written by the code before migration `0031` (`sessions.actor_kind`): migrations up to `0030_sessions`, the same rows as `0029-v2`, dashboards at version 2. It was made like `0029-v2`: restoring `store-0029-v2.sql` into a throwaway PostgreSQL 16 database, applying `0030_sessions.sql` in one transaction and recording it in `schema_migrations` with the file's SHA-256, then dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines removed; no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0030.integration.test.ts`.

## Generation `0031-v2`

`store-0031-v2.sql` is the store written by the code before migration `0032` (`value_rules.renamed_by_*`): migrations up to `0031_token_sessions`, the same rows as `0030-v2`, dashboards at version 2. It was made like `0030-v2`, restoring `store-0030-v2.sql` into a throwaway PostgreSQL 19 database, running `migrate` of the built code of `main` at `33ef37ad` (before `0032` existed) and dumping it with the same `pg_dump` options and clean-up (the psql-only `\restrict` lines and `SET transaction_timeout`, which older servers lack, removed). Test values only. It is restored by `packages/backend/test/upgrade-0031.integration.test.ts`.

## Generation `0032-v2`

`store-0032-v2.sql` is the store written by the code before migration `0033` (the table `row_rules`, and the `dashboard_messages.outcome` check allows `propose_rows` and `rows_decided`): migrations up to `0032_value_rule_renamer`, the same rows as `0031-v2`, dashboards at version 2. It was made like `0031-v2`: restoring `store-0031-v2.sql` into a throwaway PostgreSQL 19 database, running `migrate` of the built code given only migrations `0001` to `0032`, and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0032.integration.test.ts`.

## Generation `0033-v2`

`store-0033-v2.sql` is the store written by the code before migration `0034` (`value_rules.previous`): migrations up to `0033_row_rules`, the same rows as `0032-v2`, dashboards at version 2. It was made like `0032-v2`: restoring `store-0032-v2.sql` into a throwaway PostgreSQL 19 database, running `migrate` of the built code at `f984739c` (before `0034` existed) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0033.integration.test.ts`.

## Generation `0034-v2`

`store-0034-v2.sql` is the store written by the code before migration `0035` (`sources.replaced_at`): migrations up to `0034_value_rule_previous`, the same rows as `0033-v2`, dashboards at version 2. It was made like `0033-v2`: restoring `store-0033-v2.sql` into a throwaway PostgreSQL 16 database, running `migrate` of the built code at `c70f57eb` (before `0035` existed) and dumping it with the same `pg_dump` options and clean-up (no row was written through the API). Test values only. It is restored by `packages/backend/test/upgrade-0034.integration.test.ts`.

## Next generation

A new file in `packages/backend/migrations` or a new `DASHBOARD_VERSION` needs a new generation made by the code before that change (named `store-<last migration>-v<dashboard version>.sql`, with its own row above). `packages/backend/test/upgrade-fixture.test.ts` fails until it exists. Keep the older generations: each one is a store that a real installation may still have.
