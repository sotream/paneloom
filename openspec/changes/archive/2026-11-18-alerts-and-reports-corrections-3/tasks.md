## 1. Corrections

- [x] 1.1 An alert's test send posts the real event type with `test: true`; a destination test is the only `type` `test` (code: `api/alerts.ts`, `api/jobs.ts`, merged in PR 6; test: `tester-jobs-api.integration.test.ts`, now a plain test).
- [x] 1.2 The job lists and the run history page by `limit` and `offset` with a numeric `next` (code: `listJobs`, `listRuns`, merged in PR 6; test: `tester-jobs-api.integration.test.ts`, now a plain test).
