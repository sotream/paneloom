## 1. Corrections

- [x] 1.1 `specs/dashboards-api/spec.md` as corrected (spec only)
- [x] 1.2 The tester's test in `packages/backend/test/tester-joins-api.integration.test.ts` states it (the exact body `{ error: "query_rejected", message: "The query was rejected (join_no_relation)." }`, no key, constraint or table name); the code needed no change
