## 1. Corrections

- [x] 1.1 Migration `0015_alerts_reports.sql` creates `last_trigger_at` and `last_notice_at` (and no `last_notified_at`); `upgrade-0014.integration.test.ts` applies it.
- [x] 1.2 `resetAlert` keeps `lastTriggerAt` and `lastNoticeAt` (test: a reset inside the cooldown, then a breach, is suppressed).
