Spec and code. Amends `per-resource-access` tasks 3.2 and 3.6.

## 1. List level

- [x] 1.1 `GET /dashboards` rows carry `level` from the same query (the visibility predicates at `manage`, `edit`, `view`); OpenAPI text and `docs/api.md`
- [x] 1.2 Backend tests: the level per principal, hidden rows absent, paging unchanged, row equals `access.level`
- [x] 1.3 Frontend: `types.ts`, the card menu hides Rename and Delete below `edit`; component tests
