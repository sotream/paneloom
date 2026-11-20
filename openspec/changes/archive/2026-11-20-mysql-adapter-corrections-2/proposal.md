## Why

Four statements of the merged `mysql-adapter` change (capabilities `ci-pipeline` and `mysql-introspection`) do not match what the group 2 and group 3 code reads, found while closing the CI group. A merged change cannot be edited, so they are corrected here (spec only; the code and the workflow follow this text).

1. **The variable names.** The requirement names `TEST_MYSQL_URL` and `TEST_MARIADB_URL`. The merged tests of `@paneloom/data` and of the backend (and the CHANGELOG) read `MYSQL_TEST_URL` and `MARIADB_TEST_URL`, one `mysql://` URL of the root account of a server each. The names the code reads are the ones the workflow sets.
2. **Who starts the servers of the `data` job.** The requirement says the tests start the three servers. The suites read the servers from the two variables, so that a developer can use servers that are already running. In CI (`CI` set, no variable given) the script `packages/data/scripts/run-integration.mjs`, which already owns the PostgreSQL container, starts them from `packages/data/test/images/compose.yaml`: MySQL 8.4 and MariaDB 11.8 for the whole run, then MariaDB 10.11 for the MySQL suites alone (a run has one MariaDB variable). It removes them as it removes PostgreSQL. A suite with no server fails when `CI` is set and is skipped otherwise.

3. **The conformance count of task 2.13.** "21 passed and 0 skipped" is the count of the first suite. The suite has since grown to 27 checks, and on every server (PostgreSQL, MySQL 8.4, MariaDB 11.8 and 10.11) it reports `ok` with 26 passed and 1 skipped (`compile.unsupported-capability`, which needs an adapter with a narrower capability set). Where the servers are started (`run-integration.mjs`, not `global-setup.ts`) is item 2.

4. **Case variants in the category values.** The scenario "Case variants under a case-insensitive collation" ends "the docs say that a profile of case variants needs `COLLATE utf8mb4_bin`". The requirement's own statement, `SELECT DISTINCT CAST(c AS CHAR)`, folds case on every collation (the cast leaves the column's collation), a `utf8mb4_bin` column included, as the real servers show. Decided by the lead: the spec follows the code, because folding case variants in the profile is the better behaviour for a dashboard reader.

## What Changes

- `mysql-introspection`, "Sample values and category values": the profile folds case on every collation; the scenario is renamed and says so.

- `ci-pipeline`, "MySQL and MariaDB servers in the integration jobs": the variable names and the script that starts the servers (below).

## Capabilities

### Modified Capabilities

- `mysql-introspection` (added by `mysql-adapter`, not yet archived): the requirement above.
- `ci-pipeline` (the requirement added by `mysql-adapter`, not yet archived).
