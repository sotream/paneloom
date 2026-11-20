## 1. Corrections

- [x] 1.1 `specs/schema-introspection/spec.md`, `specs/query-details/spec.md`, `specs/mysql-adapter/spec.md` and `specs/sources-api/spec.md` as corrected (spec only)
- [x] 1.2 The code and tests follow: the compiler refuses a `count` with a table (`invalid_query` at `/measures/N/table`), MySQL and MariaDB write the qualified select expression in the `ORDER BY` of a joined query whose alias is also a column name (`golden/compile-joins.json` has the new `ordering/*` entries, `mysql-join-ordering.integration.test.ts` runs them on the three servers), `describeQuery` and `periodOf` follow the period rule (`period-joins.test.ts`); the tester's three `it.fails` are plain `it`; the code already maps 1044 to `auth_failed` and 1049 to `database_missing`
