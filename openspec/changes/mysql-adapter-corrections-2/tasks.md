## 1. Corrections

- [x] 1.1 `specs/ci-pipeline/spec.md` as corrected (spec only)
- [x] 1.2 The workflow and the script follow: the `integration` job sets `MYSQL_TEST_URL` and `MARIADB_TEST_URL`; `run-integration.mjs` starts the servers when `CI` is set; `mysql-env.ts` and the two backend suites fail when `CI` is set and no server is given; `packages/backend/test/data-images-compose.test.ts` keeps the support page, the compose file, the two jobs and Dependabot in agreement
- [x] 1.3 `specs/mysql-introspection/spec.md` as corrected (spec only); `docs/data-sources.md` says the profile folds case; `mysql-session.integration.test.ts` asserts it on a default-collation and a `utf8mb4_bin` column
