Spec and code. Adds to `resource-access` for the Share dialog (`per-resource-access` 3.3).

## 1. Effective level and the people role

- [x] 1.1 Migration `0018_people_role.sql` (`people.role text NULL`); write the role in `auth/people.ts` with the label
- [x] 1.2 `GET /people` answers `role`
- [x] 1.3 `effectiveLevel` on every grant of `GET` and `POST` dashboard and source grants, by the same rule as `levelOf` / `sourceLevelOf`
- [x] 1.4 Tests in `share-effective-level.integration.test.ts`: the scenarios above, and the request check agrees with `effectiveLevel` for viewer, editor, no role, token, revoked token, group
- [x] 1.5 `docs/api.md` (the grants and people rows), the OpenAPI, `CHANGELOG.md`
