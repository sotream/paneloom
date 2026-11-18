Spec and the code of slice 1d-ii. Amends `per-resource-access` task 1.7 and the source-delete line of the `sources-api` delta.

## 1. Source delete

- [x] 1.1 `DELETE /sources/{id}`: any dashboard of the source hidden from the caller gives a bare `409 source_in_use` (no list, no count), nothing deleted, with or without `dashboards=<N>`
- [ ] 1.2 Test: not reachable through the API while the route is `admin` and an admin sees all (the existing delete tests are the check for admins); the predicate is the one of `visibleDashboards`
