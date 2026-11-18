## 1. Corrections

- [x] 1.1 `measure` and `point` in the key list of an alert (code: `api/alerts.ts`, merged in PR 6; test: `jobs-api.integration.test.ts`, "a line chart takes measure and point; a card refuses them").
- [x] 1.2 `parseNetworks` refuses an entry that holds a metadata address; the tester's `it.fails` for `fc00::/7` is a plain test of the refusal (`tester-alert-channels.test.ts`).
