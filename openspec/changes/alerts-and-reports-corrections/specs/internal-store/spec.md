## ADDED Requirements

### Requirement: The timestamps of an alert's notices

The table `jobs` SHALL hold `last_trigger_at` (when the last `alert.triggered` notice was queued; the cooldown counts from it) and `last_notice_at` (when the last notice of any kind was queued; the reminder counts from it), both nullable `timestamptz`, in place of the single `last_notified_at` that the requirement "The tables of jobs" lists. No column named `last_notified_at` SHALL exist.

#### Scenario: The columns

- **WHEN** `paneloom migrate` has run
- **THEN** `jobs` has `last_trigger_at` and `last_notice_at`, both null for a new row, and no `last_notified_at`
