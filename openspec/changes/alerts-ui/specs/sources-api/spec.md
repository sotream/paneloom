## ADDED Requirements

### Requirement: Settings tell the job screens what the server can send

This requirement extends "Settings". The existing body of `GET /api/v1/settings` and `PUT /api/v1/settings` (`includeSamples`, `redactColumns`, `categoryValues`, `model`) SHALL stay as it is. For an `editor` or an `admin`, both answers SHALL also hold the **new** read-only object `jobs`:

- `email`: `{ available, allowedDomains }`. `available` is true when SMTP is configured. `allowedDomains` is `SMTP_ALLOWED_DOMAINS` as configured; an empty list means any domain.
- `webhooks`: `{ available, allowedHosts }`. `available` is true when `WEBHOOK_ALLOWED_HOSTS` is not empty. `allowedHosts` lists each allowed host as `host`, or `host:port` when the port is not 443, in the configured order.
- `minPeriodMinutes`: `JOBS_MIN_PERIOD`.

For a `viewer` the answers SHALL NOT hold `jobs`. `jobs` SHALL NOT be accepted by `PUT` (an unknown key is `400` as today). It SHALL NOT hold the SMTP host, port, user, password or sender, nor any webhook URL or secret. No endpoint is added: `GET /settings` is the existing response that describes the server's configuration.

#### Scenario: An editor reads what can be sent

- **GIVEN** SMTP configured with `SMTP_ALLOWED_DOMAINS=example.test`, `WEBHOOK_ALLOWED_HOSTS=hooks.example.test,alerts.example.test:8443` and `JOBS_MIN_PERIOD=5`
- **WHEN** an editor calls `GET /api/v1/settings`
- **THEN** the body has `jobs { email { available: true, allowedDomains: ["example.test"] }, webhooks { available: true, allowedHosts: ["hooks.example.test", "alerts.example.test:8443"] }, minPeriodMinutes: 5 }` and no SMTP host or credential

#### Scenario: A viewer

- **WHEN** a viewer calls `GET /api/v1/settings`
- **THEN** the body is the existing one without `jobs`

#### Scenario: Nothing configured

- **GIVEN** no SMTP and no allowed webhook hosts
- **WHEN** an admin calls `GET /api/v1/settings`
- **THEN** `jobs.email.available` and `jobs.webhooks.available` are false and both lists are empty
