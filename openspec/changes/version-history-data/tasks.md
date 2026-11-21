Spec first; the code follows in its own pull requests, one commit per task. No other change is touched. This change is what tasks 2.1 and 2.2 of `version-history-list` wait for.

## 1. Spec

- [x] 1.1 This change: proposal, design with the decisions, tasks, the `dashboard-versions` delta (spec only)

## 2. Backend

- [ ] 2.1 Migration `0019_version_restored.sql` (`restored_from integer`, `restored_from_at timestamptz`, both nullable); an upgrade fixture generation and its integration test cover it
- [ ] 2.2 `api/store.ts` `addVersion` takes an optional `restored` (`{ version, at }`) and writes it with the version; the revert route in `api/dashboards.ts` passes the version it read and that version's `created_at`
- [ ] 2.3 `GET /dashboards/:id/versions` selects the three actor columns and the two new ones and returns `actor` and `restoredFrom` as "The versions list names the actor of each version" says; tests for each scenario, including that no id, kind or email is in the answer
- [ ] 2.4 `api/openapi.ts` (the list's response), `docs/api.md`, `CHANGELOG.md`

## 3. Frontend

- [ ] 3.1 `packages/frontend/src/api.ts` `VersionEntry` gets `actor` and `restoredFrom`; the Version history rows use them (task 4.3 of `version-history-list`)

## 4. Tester

- [ ] 4.1 Black-box tests from the spec only: the actor of the caller's own version, another's, a version with none, a revert with and without its source version still present

## 5. Checks

- [ ] 5.1 `pnpm check` passes; `openspec validate version-history-data --strict` is valid
