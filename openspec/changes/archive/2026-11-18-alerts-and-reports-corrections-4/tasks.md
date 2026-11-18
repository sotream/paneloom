## 1. Corrections

- [x] 1.1 One deadline over lookup, connect, greeting and send; on expiry class `timeout`, retried (code: `notify/smtp.ts`; test: `smtp-deadline.test.ts`).
- [x] 1.2 `ENOTFOUND` and `EAI_AGAIN` give class `network`, not final (code unchanged, already so; test: `smtp-deadline.test.ts`).
- [x] 1.3 The viewer's schema scenario calls without `samples` (spec only; code and tests follow `sources-api`).
- [x] 1.4 The MySQL conformance requirement allows the one skip `compile.unsupported-capability` (spec only; test: `mysql-conformance.integration.test.ts`).
- [x] 1.5 The audit entries of an alert and a report may hold `sql` and `params` as a run entry does; nothing else carries them (spec only; code and tests follow `audit-log`).
