Spec and code. Corrects `share-effective-level`; archive after it.

## 1. limit and owner

- [ ] 1.1 `limit` on every grant of `GET` and `POST` dashboard and source grants, from the same facts as `effectiveLevel` (`effectiveLevelOf` in `api/grants.ts`)
- [ ] 1.2 `owner` in `GET /dashboards/{id}/grants`: principal and label as for a grant, `role`, `effectiveLevel` by `levelOf` with the dashboard's real mode, `limit`
- [ ] 1.3 Tests in `share-effective-level.integration.test.ts`: every scenario above, and the owner's `effectiveLevel` agrees with the owner's own read and `PUT` in both modes
- [ ] 1.4 `docs/api.md` (the grants row), the OpenAPI, `CHANGELOG.md`
