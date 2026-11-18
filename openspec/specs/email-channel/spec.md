# email-channel Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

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

### Requirement: Recipients

A job's recipients SHALL be a list of at most 10 distinct addresses (compared in lower case). An address SHALL be an ASCII `addr-spec` of at most 254 characters, a local part of at most 64 characters from the RFC 5322 atom set and dots (no quoted string, no comment, no display name, no space, no control character, no `,`, `;`, `<`, `>`), and a domain of dot-separated labels (letters, digits, hyphen) with at least one dot; an internationalised domain SHALL be given in its ASCII (`xn--`) form. With `SMTP_ALLOWED_DOMAINS` set, an address whose domain (lower case) is not in the list SHALL be refused: `422` `recipient_not_allowed` at save, and a final `blocked` delivery at send time if the list changed since. A job with an email channel SHALL have at least one recipient.

#### Scenario: Addresses

- **WHEN** a job is saved with each of these as its only recipient: `a@example.test`, `a@xn--e1afmkfd.test`, `A@Example.Test` together with `a@example.test`, `"a b"@x.test`, `a@x.test\r\nBcc: v@x.test`, `Name <a@x.test>`, `a@localhost`, `a@x.test,b@x.test`
- **THEN** the first two are `201`, and each other is `400` `invalid_request` at `/recipients/<i>` (the duplicate at the second occurrence); and a list of 11 valid addresses is `400` at `/recipients`

#### Scenario: Domain allowlist

- **GIVEN** `SMTP_ALLOWED_DOMAINS=example.test`
- **WHEN** a job is saved with `a@example.test` and with `a@sub.example.test` and `a@other.test`
- **THEN** the first is saved and the others are `422` `recipient_not_allowed` (the match is exact, a sub-domain must be listed)

### Requirement: The message

Each recipient SHALL get its own message (the envelope and the `To` header hold that one address; no `Cc` or `Bcc`). The message SHALL be `text/plain; charset=utf-8` only: no HTML part, no image, no remote content, no tracking link, no attachment. The `From` and envelope sender SHALL be `SMTP_FROM`. The subject SHALL be one of `[Paneloom] Alert triggered: <name>`, `[Paneloom] Alert recovered: <name>`, `[Paneloom] Alert still triggered: <name>`, `[Paneloom] Alert could not be checked: <name>`, `[Paneloom] Report: <name>`, with `[Test] ` in front for a test send. The body SHALL be built from the notice: the dashboard title, one line per item (title, formatted value, the bucket date when there is one, or `no data`, or `unavailable (<class>)`), for an alert the condition in words and the previous and present state, the time in UTC, "No dashboard filters applied.", a link to the dashboard when `PUBLIC_URL` is set (`<PUBLIC_URL>/#/dashboards/<id>`), and a footer saying why the person receives it. Headers SHALL be set as fields by the mail library, never by joining strings; every user-supplied string (job name, titles) SHALL be checked for control characters (CR, LF, NUL, other C0, DEL, line and paragraph separators, bidirectional controls) and a string that has one SHALL be refused for the message and the delivery SHALL fail finally (class `unsafe_text`). The message SHALL carry `Auto-Submitted: auto-generated` and `Message-ID: <delivery id@domain of SMTP_FROM>`. The library SHALL be configured so that it can read no file and fetch no URL for a message.

#### Scenario: A plain message

- **WHEN** an alert triggers for one recipient
- **THEN** the message has one `text/plain` part, the recipient only in `To` and the envelope, `Auto-Submitted`, a `Message-ID` equal to the delivery id at the domain, and a link ending `#/dashboards/<id>`; the raw message has no `<html`, no `http://` and no `src=`

#### Scenario: Header injection through a name

- **GIVEN** a job name that was stored through a path that skipped input validation and contains `x\r\nBcc: victim@x.test`
- **WHEN** the message is built
- **THEN** the delivery fails with class `unsafe_text`, nothing is sent, and no `Bcc` header exists in any message

#### Scenario: No links without a public address

- **GIVEN** `PUBLIC_URL` unset
- **WHEN** a report is sent
- **THEN** the body has no link line and says the dashboard's title
