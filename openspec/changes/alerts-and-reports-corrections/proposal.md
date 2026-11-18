## Why

Two points of the merged text of `alerts-and-reports` that the implementation of pull request 2 settled. A merged change cannot be edited, so they are corrected here.

1. **The stored alert state has two timestamps, not one.** The text lists one column, `last_notified_at`. The reducer (`jobs/alert-state.ts`, merged with PR 4a) keeps two: when the last `alert.triggered` notice was queued (the cooldown) and when the last notice of any kind was queued (the reminder). One column cannot hold both, so the table has `last_trigger_at` and `last_notice_at` and no `last_notified_at`.
2. **A reset keeps the notice timestamps.** The text says a change of widget, measure, point or condition "resets the state to `ok` without a notice". It does not say what happens to the cooldown. If the reset also cleared the timestamps, an editor could change a condition and back to have a `triggered` notice sent inside the cooldown. The reset clears the state, the streak, the failures and `notified_trigger` only; `last_trigger_at` and `last_notice_at` are kept.

## What Changes

- `internal-store`: the two columns replace `last_notified_at` in the table `jobs` (migration `0016_alerts_reports.sql`).
- `alerts`: the reset keeps the notice timestamps; a scenario shows the cooldown holding after a reset.
- Code: already so in `resetAlert`; pull request 2 adds a test.

## Capabilities

### Modified Capabilities

- `internal-store` and `alerts` (added by `alerts-and-reports`, not yet archived): the requirements below.
