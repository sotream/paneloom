## MODIFIED Requirements

### Requirement: The probe is documented

`docs/threat-model.md` SHALL say, in the row for server-side request forgery and in "Not covered", that "Test connection" and "Connect PostgreSQL" connect to any host the admin names (the host of a URL and the `host` field are checked for syntax only, a Unix socket path is refused, and a loopback, private or link-local address is allowed), that the answer tells an admin whether a host answers, whether it speaks PostgreSQL and whether the credentials work (the reasons `host_unreachable`, `auth_failed`, `database_missing`), so an admin can map the network the service runs in, and which controls apply: the `admin` role, `RATE_LIMIT_SOURCE_TEST` (per actor and per replica) and `RATE_LIMIT_SOURCE_TEST_GLOBAL` (all actors, per replica), the 10 second connect timeout and the 20 second bound of the probe, the field form only on the test route, no echo of the host, user, password or driver text in any answer or log, and no write path. It SHALL say what stays open: the limits are per replica (the total is the number of replicas times the ceiling); a person who can sign in as admin can still probe at the ceiling's rate; the reason codes (`host_unreachable`, `auth_failed`, `database_missing`, `certificate_untrusted` and the rest) are an oracle that tells an admin what is at an address, by design, because the dialog needs them; `POST /sources` is bounded per actor only (it is not under the ceiling, so probes cannot block registration), so an admin with many tokens can use it as a slower probe, and a failed registration leaves no row; and the address policy is none. It SHALL keep pointing to `docs/release-checklist.md` for the gaps. The evidence cell of the row SHALL name the test files of the route.

#### Scenario: The row and the gap

- **WHEN** `docs/threat-model.md` is read
- **THEN** the forgery row and the "Not covered" list both name Test connection and both limits, say that the ceiling counts only the test route, say what the limits do not bound (replicas, the reason codes, `POST /sources` per actor), and every path in the evidence cell exists

## ADDED Requirements

### Requirement: The TLS choices are documented

`docs/threat-model.md` and `docs/security.md` SHALL say what each SSL mode protects against, for the connection from the service to a PostgreSQL source: `verify-full` (the default for every host but `localhost`, `127.0.0.1` and `::1`) keeps a passive observer and an attacker between the service and the database from reading the password and the data, and stops the attacker from posing as the server, because the certificate chain and the host name are checked; `no-verify` ("Encrypt without verifying") hides the traffic from a passive observer but does not stop a man-in-the-middle, who can read the password and the data; `disable` stops neither. They SHALL say that a CA certificate entered for a source is trusted for that source only and replaces the default authorities for it, that it is stored encrypted and never shown again, that a source made before this change keeps the connection it stored (a URL without `sslmode` connects without encryption) and has to be registered again to change it, that the URL form is checked like the fields (no password, no socket, no file parameters), and that the driver is told its TLS settings, user and password explicitly so the service's own `PG*` variables are never used for a source. The row "exposure of source credentials" SHALL name the TLS modes in its control cell.

#### Scenario: Modes in the document

- **WHEN** `docs/threat-model.md` and `docs/security.md` are read
- **THEN** each says that `verify-full` stops a man-in-the-middle and `no-verify` and `disable` do not, that the default is `verify-full` except for the three local names, and that a CA certificate is per source, encrypted and never returned

#### Scenario: Old sources

- **WHEN** the section on stored sources is read
- **THEN** it says that a source without `sslmode` in its stored URL connects without encryption and that registering it again with the fields gives the new default
