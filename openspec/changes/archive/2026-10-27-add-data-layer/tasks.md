## 1. Package and shared types

- [ ] 1.1 Create `packages/data` (`@paneloom/data`): `package.json` with `@paneloom/catalog` (`workspace:*`) and `pg` (exact), `@types/pg` dev, scripts, `exports` (`.`, `./conformance`, `./testing`), tsconfig; update the lockfile (spec `data-package`)
- [ ] 1.2 `DataError`, `dataErrorCodes`, `defaultLimits`, result and limit types, `Capabilities`, `Schema` types, `DataSourceAdapter`, `Connection`
- [ ] 1.3 `createAdapterRegistry`
- [ ] 1.4 Tests: every scenario of `data-package` that needs no database (exports, shapes, error codes, registry, limits validation)

## 2. Compiler

- [ ] 2.1 `compileQuery` used by `createPostgresAdapter().compile`: structure through `querySpecSchema`, the eight ordered checks, closed SQL grammar, parameters, quoting, `columns`, deep freeze and the registry of produced `Compiled` objects (spec `query-compiler`)
- [ ] 2.2 `assertSingleSelect` as the token allow-list
- [ ] 2.3 `injectionCorpus` with every entry of the spec, and the `{ capabilities }` option of `createPostgresAdapter`
- [ ] 2.4 Tests: every scenario of `query-compiler` that needs no database, including the corpus through `compile` alone and the exact SQL examples

## 3. PostgreSQL adapter

- [ ] 3.1 `connect`: config validation, pool of at most 4, per-session settings, schema check, error mapping without secrets, `PostgresConnection.describeSession`
- [ ] 3.2 `execute`: limits validation, brand check, `assertSingleSelect`, read-only transaction, parameterised `statement_timeout`, row cap (cursor or limited read), value mapping through per-connection type parsers, cancel through a second connection, error mapping, `close`
- [ ] 3.3 `introspect`: catalog queries, privileges, type mapping, truncation, samples, redaction, `toSourceSchema`
- [ ] 3.4 `unsafeExecuteForTests` under `./testing`
- [ ] 3.5 Integration tests: every scenario of `postgres-adapter`, `schema-introspection` and `read-only-enforcement`

## 4. CSV

- [ ] 4.1 `analyzeCsv`: encoding, delimiter, quoting, limits, errors with `details`, type inference; `sanitizeIdentifier`; `csvDefaultLimits`
- [ ] 4.2 `loadCsv` and `dropDataset` with the guards, the single transaction, marker comment and grant
- [ ] 4.3 Tests: unit tests for all `analyzeCsv` and `sanitizeIdentifier` scenarios; integration tests for loading, reading back through the adapter, atomicity, guards and dropping

## 5. Conformance suite

- [ ] 5.1 `conformanceFixture`, `runConformance` with the 18 checks, isolation, timeouts, report
- [ ] 5.2 Fake adapters and the broken-adapter wrappers; tests of the suite itself (unit, no database where possible)
- [ ] 5.3 The Postgres subject and the integration test that requires the report

## 6. Test infrastructure and CI

- [ ] 6.1 Container helper (`pa-data-<hex>`, pinned image read from `deploy/compose.yaml`, ready wait, guaranteed removal, signal handling), reference environment setup, sequential files
- [ ] 6.2 Job `data` in `.github/workflows/ci.yaml`; static test of the workflow constraints
- [ ] 6.3 Confirm `pnpm check` runs without Docker

## 7. Documentation and close-out

- [ ] 7.1 `docs/data-sources.md`: role script, limits, value mapping, CSV rules, error codes, read-only layers, writing an adapter with `runConformance`
- [ ] 7.2 Test that the document contains every error code, the role script statements, the 18 check ids
- [ ] 7.3 Run `pnpm check`, `pnpm --filter @paneloom/data test:integration`, `pnpm build`; report anything not run
