## MODIFIED Requirements

### Requirement: SMTP configuration

Email SHALL be available only when `SMTP_HOST` is set. `SMTP_PORT` (1 to 65535, default 587), `SMTP_TLS` (`starttls`, the default: the connection is upgraded and a server that does not offer STARTTLS is refused; `tls`: implicit TLS, usually port 465; `none`: no TLS, for a relay on a trusted network), `SMTP_USER` (with `SMTP_PASSWORD` or `SMTP_PASSWORD_FILE`, both or neither), `SMTP_FROM` (required with `SMTP_HOST`; a single address, no display name), `SMTP_ALLOWED_DOMAINS` (a comma list of domains, optional), `SMTP_TIMEOUT` (1 to 120 seconds, default 20; one deadline for the whole attempt, started before the host name is looked up and covering the lookup, connect, greeting and send together; when it expires the attempt ends with class `timeout`, not final). A host name that does not resolve (`ENOTFOUND`, `EAI_AGAIN`) SHALL end the attempt with class `network`, not final, so it is retried, as for a webhook. With `starttls` and `tls` the certificate SHALL be verified against the system roots and the host name, with TLS 1.2 or newer; the SMTP password SHALL never be sent without TLS unless `SMTP_TLS=none` was chosen. `SMTP_TLS=none` SHALL log one warning at start. `SMTP_HOST` unset with any other `SMTP_*` set SHALL be a configuration error naming the variable. With `SMTP_HOST` set and `SMTP_ALLOWED_DOMAINS` empty, the service SHALL log one warning at start that any address may receive mail. A request to save a job with an email channel while email is not available SHALL be `422` `channel_unavailable` with `channel: "email"`.

#### Scenario: Valid and invalid

- **WHEN** `serve` starts with `SMTP_HOST=smtp.example.test`, `SMTP_FROM=alerts@example.test` and with `SMTP_FROM=Paneloom <a@x.test>`, `SMTP_USER` without a password, `SMTP_PORT=0`, and with `SMTP_PORT=587` alone
- **THEN** the first starts (with the allowlist warning); each other exits `1` naming the variable

#### Scenario: Not configured

- **GIVEN** no `SMTP_HOST`
- **WHEN** an alert is saved with recipients
- **THEN** the answer is `422` `channel_unavailable`

#### Scenario: STARTTLS is required

- **GIVEN** `SMTP_TLS=starttls` and a server that does not offer STARTTLS
- **WHEN** a delivery is tried
- **THEN** nothing, and no credential, is sent in clear; the attempt fails with class `tls` and is final

#### Scenario: One deadline

- **GIVEN** `SMTP_TIMEOUT` of 1 second, a lookup that answers after 600 ms and a server that never sends a greeting
- **WHEN** a delivery is tried
- **THEN** the attempt ends with class `timeout` after about 1 second, not 1.6

#### Scenario: A host that does not resolve

- **GIVEN** a host name for which the lookup fails with `ENOTFOUND`
- **WHEN** a delivery is tried
- **THEN** the attempt fails with class `network`, not final
