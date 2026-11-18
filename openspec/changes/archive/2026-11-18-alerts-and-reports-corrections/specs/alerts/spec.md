## ADDED Requirements

### Requirement: A reset keeps the notice timestamps

The reset of an alert's state (a change of widget, measure, point or condition) SHALL set the state to `ok` and clear the streak, the failure count and the flag that a `triggered` notice was sent, and SHALL NOT clear `last_trigger_at` or `last_notice_at`, so a reset cannot be used to have a `triggered` notice sent inside the cooldown or a reminder sent early.

#### Scenario: A reset does not dodge the cooldown

- **GIVEN** an alert with `cooldownMinutes` 60 that sent `alert.triggered` 10 minutes ago
- **WHEN** an editor changes its threshold (a reset) and the next check breaches
- **THEN** the state becomes `triggered`, and no `alert.triggered` notice is sent until the 60 minutes have passed
