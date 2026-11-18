Spec and migration only. Amends `per-resource-access` task 1.1 and 1.3/1.4 (the owner is matched by kind and id).

## 1. Migration

- [x] 1.1 `0017_resource_access.sql`: `dashboards.owner_kind text CHECK (owner_kind IN ('user','token','static'))`, a check that `owner_id` and `owner_kind` are both set or both NULL, both backfilled from the actor of version 1 (NULL when the actor or its kind is unknown); `CHECK` on `dashboard_grants.level` (`view|edit|manage`) and `source_grants.level` (`use`). Test in `upgrade-0016.integration.test.ts`
- [ ] 1.2 `api/grants.ts` and `store.ts` (slice 1b): the owner is matched by `owner_kind` and `owner_id` together, never by id alone; `insertDashboard` writes both
- [ ] 1.3 Test (slice 1b): a user whose `sub` equals a token id, and one whose id equals `static`, get no owner rights; an owner of unknown kind has none
