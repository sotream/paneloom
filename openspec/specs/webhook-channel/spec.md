# webhook-channel Specification

## Purpose
TBD - created by archiving change alerts-and-reports. Update Purpose after archive.

## Requirements

### Requirement: Destinations are admin records, sealed at rest

A webhook destination SHALL be a record `{ id, name, url, secret }` created by an `admin` through `POST /api/v1/webhooks`. `name` is 1 to 80 characters without control characters and unique (`409` `webhook_name_taken`). At most 20 destinations exist (`409` `webhooks_limit`). The URL SHALL be stored only as the ciphertext `v1.<iv>.<data>` of `encryptSecret` with the additional data `<id>:webhook-url`, and the secret only as `v1.<iv>.<data>` with `<id>:webhook-secret`, with the key `SECRET_KEY`, as source credentials are; no plaintext copy of either SHALL exist in any table, log, audit entry, metric or response. A response SHALL show `id`, `name`, `host`, `port`, `urlSet`, `secretSet`, `secretRotatedAt`, `previousSecretUntil`, `createdAt`, `createdBy`, never the URL (its path may carry a token) and never the secret. A destination used by a job SHALL NOT be deletable (`409` `webhook_in_use` with the ids of the jobs); an unused one is deleted with `204`. A ciphertext that does not decrypt (another `SECRET_KEY`, a copied row) SHALL make the delivery fail finally with class `secret_unreadable` and be logged with the destination id only.

#### Scenario: Not plaintext, not returned

- **GIVEN** a destination created with the URL `https://hooks.example.test/in/CANARY-PATH` and its secret shown once
- **WHEN** every text column of every table of the store, the audit log, the responses of `GET /webhooks`, `GET /webhooks/{id}` and the log are searched for `CANARY-PATH` and for the secret
- **THEN** none contains either, and `url_ciphertext` and `secret_ciphertext` start with `v1.`

#### Scenario: Bound to its row

- **GIVEN** the `secret_ciphertext` of destination A copied into destination B's row
- **WHEN** a delivery to B is tried
- **THEN** it fails finally with class `secret_unreadable`, and nothing is sent

#### Scenario: In use

- **GIVEN** a destination attached to an alert
- **WHEN** it is deleted
- **THEN** the answer is `409` `webhook_in_use` listing the alert id, and it is still there

### Requirement: The URL rules, at save and at every send

Webhooks SHALL be available only when `WEBHOOK_ALLOWED_HOSTS` is set; a `POST /webhooks` otherwise is `422` `channel_unavailable` with `channel: "webhook"`. `WEBHOOK_ALLOWED_HOSTS` SHALL be a comma list of entries `host` or `host:port`, each lower-cased with at most one trailing dot removed; an entry that is an IP literal, has a wildcard, a path or a scheme is a configuration error naming the variable. A destination URL SHALL be parsed with the WHATWG `URL` parser and SHALL be refused (`422` `webhook_blocked` with a `reason`, at save, and a final `blocked` delivery at send) unless all of these hold: the scheme is `https`; there is no userinfo (`reason` `userinfo`); there is no query string and no fragment (`query`); the host, lower-cased with one trailing dot removed, is not an IP literal in any form (`host_is_ip`: `net.isIP` is non-zero for the parsed host, so `2130706433`, `0177.0.0.1`, `0x7f.1`, `127.1`, `[::1]` and `[::ffff:127.0.0.1]` are all refused); the host equals an entry of the list exactly (`host_not_allowed`: no suffix and no sub-domain match, no wildcard); the port is the entry's port, or 443 when the entry has none (`port_not_allowed`); the URL is at most 2048 characters. The same check SHALL run again at every send, from the decrypted URL and the present value of the variable, so a host removed from the list stops delivery without an edit.

#### Scenario: Accepted and refused URLs

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS=hooks.example.test,alerts.example.test:8443`
- **WHEN** destinations are created for `https://hooks.example.test/in/1`, `https://HOOKS.example.test./in/1`, `https://alerts.example.test:8443/x`, and for `http://hooks.example.test/`, `https://hooks.example.test:8443/`, `https://alerts.example.test/`, `https://hooks.example.test@evil.test/`, `https://evil.test@hooks.example.test/` (userinfo), `https://hooks.example.test/?token=1`, `https://hooks.example.test/#x`, `https://x.hooks.example.test/`, `https://hooks.example.test.evil.test/`, `https://evil.test/hooks.example.test`, `https://2130706433/`, `https://0177.0.0.1/`, `https://[::1]/`, `https://[::ffff:7f00:1]/`
- **THEN** the first three are `201`; every other is `422` `webhook_blocked` with the reason of its rule (the two with userinfo are `userinfo`, the last four are `host_is_ip`)

#### Scenario: The list changes

- **GIVEN** a destination that works, and the operator removes its host from the variable and restarts
- **WHEN** a delivery to it is tried
- **THEN** it is `blocked` with `host_not_allowed` and is final, and no connection is opened

#### Scenario: Off by default

- **GIVEN** `WEBHOOK_ALLOWED_HOSTS` unset
- **WHEN** `POST /webhooks` is called
- **THEN** the answer is `422` `channel_unavailable`

### Requirement: Every resolved address is vetted, and the connection is pinned

At each attempt the sender SHALL resolve the host once (all A and AAAA records) and SHALL refuse the delivery as `blocked` (`address_blocked`) if the answer is empty or **any** address is not allowed. An address is not allowed when it lies in: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.0.0.0/24`, `192.0.2.0/24`, `192.88.99.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `198.51.100.0/24`, `203.0.113.0/24`, `224.0.0.0/4`, `240.0.0.0/4` (which includes `255.255.255.255`); or `::/128`, `::1/128`, `::/96`, `64:ff9b::/96`, `64:ff9b:1::/48`, `100::/64`, `2001::/32` (Teredo), `2001:db8::/32`, `2002::/16` (6to4), `fc00::/7`, `fe80::/10`, `fec0::/10`, `ff00::/8`; or is one of the metadata addresses `169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`. An IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) SHALL be judged as the IPv4 address inside it. `WEBHOOK_ALLOWED_NETWORKS` (a comma list of CIDRs and addresses, parsed as `TRUST_PROXY` is) MAY allow addresses that lie in the private ranges (`10/8`, `172.16/12`, `192.168/16`, `fc00::/7`) or loopback (`127/8`, `::1`) only; an entry that does not lie wholly inside one of those ranges is a configuration error, and so is an entry that holds a metadata address (`169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`) even when it lies inside one of those ranges (`fc00::/7` and `fd00::/8` hold `fd00:ec2::254`), so a link-local, metadata, multicast, unspecified or transition address can never be allowed; an operator who needs an internal receiver in `fc00::/7` lists the narrower range that holds it (`fd12:3456::/32`). The TCP connection SHALL be made to a vetted address of the answer (the others in order if it fails to connect), never by name again; the TLS server name, the `Host` header and the certificate check SHALL use the allowlisted host name; the TLS version SHALL be 1.2 or newer and the certificate verified against the system roots. The sender SHALL NOT keep a connection between attempts and SHALL NOT use a proxy.

#### Scenario: The deny list

- **GIVEN** a resolver stub that answers, for the allowlisted name, each of: `10.1.2.3`; `127.0.0.1`; `169.254.169.254`; `100.100.100.200`; `100.64.0.1`; `192.168.0.9`; `0.0.0.0`; `::1`; `::ffff:127.0.0.1`; `::ffff:a9fe:a9fe`; `fd00:ec2::254`; `fe80::1`; `fc00::1`; `64:ff9b::7f00:1`; `2002:7f00:1::`; and `93.184.216.34`
- **WHEN** a delivery is tried for each
- **THEN** the first fifteen are `blocked` with `address_blocked` and no connection is opened; the last connects

#### Scenario: One bad address among good ones

- **GIVEN** a name that resolves to `93.184.216.34` and `10.0.0.5`
- **WHEN** a delivery is tried
- **THEN** it is `blocked`, and no connection is opened to either address

#### Scenario: DNS rebinding

- **GIVEN** a resolver that answers `93.184.216.34` to the first query for the name and `127.0.0.1` to the second, and a loopback server standing in for the public one
- **WHEN** a delivery is tried
- **THEN** the sender resolves once, connects to `93.184.216.34` (never to loopback), and the loopback server receives no request; and when the first answer is already private, the delivery is `blocked`

#### Scenario: Re-checked at send time

- **GIVEN** a destination saved while its name resolved to a public address, and later the name resolves to `10.0.0.5`
- **WHEN** a delivery is tried
- **THEN** it is `blocked` with `address_blocked`

#### Scenario: An internal receiver by opt-in

- **GIVEN** `WEBHOOK_ALLOWED_NETWORKS=10.20.0.0/16` and a name that resolves to `10.20.1.5`, and then to `10.30.1.5`, and then to `169.254.169.254`
- **WHEN** deliveries are tried
- **THEN** the first connects, the second and third are `blocked`; and `WEBHOOK_ALLOWED_NETWORKS=169.254.0.0/16`, `=0.0.0.0/0`, `=fc00::/7` (it holds a metadata address) or `=fd00::/8` is a configuration error, while `=fd12:3456::/32` is accepted

#### Scenario: The certificate is for the allowlisted name

- **GIVEN** a server at a vetted address that presents a certificate for another name
- **WHEN** a delivery is tried
- **THEN** it fails with class `tls` and is final

### Requirement: No redirects, bounded time and size, nothing echoed

A delivery SHALL send one `POST` and SHALL NOT follow any redirect: a `3xx` status SHALL end the delivery as `failed` with class `redirect`, and its `Location` SHALL NOT be read or used. The whole attempt (resolution, connect, TLS, request and response) SHALL be bounded by `WEBHOOK_TIMEOUT` (1 to 60 seconds, default 10); an attempt over it is aborted (`timeout`). The sender SHALL read at most 16 KiB of the response and SHALL then close the connection; the response body, its headers and its reason phrase SHALL never be stored, logged, audited, put in a metric or returned. The class of a result SHALL be one of `2xx` (sent), `redirect`, `4xx`, `5xx`, `timeout`, `blocked`, `tls`, `network`, `secret_unreadable`, `limit`, `stale`. A request body SHALL be at most 16 KiB.

#### Scenario: A redirect to an internal address

- **GIVEN** a vetted receiver that answers `302` with `Location: http://169.254.169.254/latest/meta-data/`
- **WHEN** a delivery is tried
- **THEN** one request is made, no second connection is opened, and the delivery ends `failed` with class `redirect`

#### Scenario: A slow and an endless response

- **GIVEN** a receiver that sends one byte a second, and one that sends 10 MiB of body
- **WHEN** deliveries are tried with `WEBHOOK_TIMEOUT=2`
- **THEN** the first ends with class `timeout` at about 2 seconds; the second is cut at 16 KiB and, when its status was `200`, the delivery is `sent`; no body byte is kept

#### Scenario: The answer is not echoed

- **GIVEN** a receiver that answers `500` with the body `CANARY-RESPONSE` and a header `X-Canary: CANARY-HEADER`
- **WHEN** the delivery fails and the history, the audit log and the log are read
- **THEN** they show the class `5xx` only

### Requirement: The signed body

Each request SHALL have the headers `Content-Type: application/json`, `User-Agent: Paneloom/<version>`, `X-Paneloom-Delivery` (the delivery id), `X-Paneloom-Timestamp` (the Unix time in seconds at this attempt) and `X-Paneloom-Signature`: `v1=<hex>` where `<hex>` is the HMAC-SHA256, keyed with the destination's secret (the text `whsec_...` as bytes), of the string `<timestamp>.<delivery id>.<raw body bytes>`; while a previous secret is still valid (24 hours after a rotation) the header SHALL hold both signatures, newest first, separated by one space. The body SHALL be a JSON object `{ id, type, createdAt, test, job: { id, kind, name }, dashboard: { id, title, url? }, alert?: {...}, items: [...] }` built from the notice (`type` one of `alert.triggered`, `alert.recovered`, `alert.still_triggered`, `alert.error`, `report`; `items[]` with `title`, `status`, `value` (a number or null), `formatted`, `bucket?`), and SHALL hold no other field. The secret SHALL be `whsec_` followed by 43 base64url characters (32 random bytes). It SHALL be returned in the `201` of `POST /webhooks` and in the `200` of `POST /webhooks/{id}/rotate`, once, and never again; a rotation SHALL keep the previous secret valid for 24 hours and then discard it. Retries of one delivery SHALL send the same id and body with a fresh timestamp and signature.

#### Scenario: A receiver verifies

- **GIVEN** a receiver that holds the secret
- **WHEN** it recomputes HMAC-SHA256 over `<X-Paneloom-Timestamp>.<X-Paneloom-Delivery>.<body>`
- **THEN** it equals the `v1` value; a changed body byte, a changed timestamp or another delivery id does not

#### Scenario: Rotation overlap

- **WHEN** a secret is rotated and a delivery is sent within the next 24 hours, and another after 25 hours
- **THEN** the first carries two `v1` signatures (the receiver may check either), the second one; the old secret is gone from the store

#### Scenario: Shown once

- **WHEN** `GET /webhooks/{id}` is called after creation and after a rotation
- **THEN** it has `secretSet: true`, `secretRotatedAt`, and no secret

#### Scenario: A retry

- **GIVEN** a first attempt that timed out
- **WHEN** the delivery is retried
- **THEN** the request has the same `X-Paneloom-Delivery` and the same body bytes and a newer timestamp and a signature that verifies for it

#### Scenario: No data outside the notice

- **GIVEN** the canaries of `notification-delivery`
- **WHEN** a webhook body is captured
- **THEN** it holds only the fields above, and no row, SQL, column name, source name or address

### Requirement: Test a destination

`POST /api/v1/webhooks/{id}/test` (`admin`) SHALL send one signed request of `type` `test` with `test: true` and a body that holds only the destination's name and the time, once and without retries, through the same checks, limits and sender as a delivery, and SHALL answer `200 { status, class }` (`status` `sent` or `failed` or `blocked`; the class as above) with `200` even when the receiver failed. It SHALL take the destination's hourly send unit and the actor's `RATE_LIMIT_JOB_ACTIONS` window, and write a `notify` audit entry.

#### Scenario: A test

- **WHEN** an admin tests a destination whose receiver answers `204`, and one whose host resolves to `10.0.0.5`
- **THEN** the answers are `{ status: "sent", class: "2xx" }` and `{ status: "blocked", class: "blocked" }` with a `reason` of `address_blocked`, and a viewer or an editor gets `403`
