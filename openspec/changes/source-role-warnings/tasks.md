## 1. Backend

- [x] 1.1 The migration of `connect-postgres-tls-hardening` (`00NN_source_ca.sql`) also adds `role_warnings jsonb` (nullable, no default, no backfill); its upgrade fixture and test cover both columns
- [x] 1.2 `api/sources.ts`: `POST /api/v1/sources` stores the warnings it computed (`NULL` when there are none) in the same `INSERT`
- [x] 1.3 `api/store.ts`: `sourceView` returns `warnings` of a `postgres` source when the column holds at least one, in every route that returns a source
- [x] 1.4 Integration test: a source whose role can create tables has the warning in the `201`, in `GET /api/v1/sources` and in `GET /api/v1/sources/:id`, and still has it after the service is restarted; a read-only role has none; the column is `NULL` for it and for a `csv` source

## 2. Frontend (later change, with the dialog)

- [x] 2.1 `packages/frontend/test/sources.test.tsx`: a list answer with `warnings` shows the warning Notice of that row, without a connect in the same session

## 3. Docs

- [x] 3.1 `docs/api.md` (the row of `POST /api/v1/sources` and of `GET /api/v1/sources/{id}`), `CHANGELOG.md`
