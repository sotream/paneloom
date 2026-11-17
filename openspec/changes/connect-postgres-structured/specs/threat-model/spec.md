## ADDED Requirements

### Requirement: The probe is documented

`docs/threat-model.md` SHALL say, in the row for server-side request forgery and in "Not covered", that "Test connection" and "Connect PostgreSQL" connect to any host the admin names (the host of a URL and the `host` field are checked for syntax only, and a loopback, private or link-local address is allowed), that the answer tells an admin whether a host answers, whether it speaks PostgreSQL and whether the credentials work (the reasons `host_unreachable`, `auth_failed`, `database_missing`), so an admin can map the network the service runs in, and which controls apply: the `admin` role, `RATE_LIMIT_SOURCE_TEST` (per actor and per replica), the 10 second connect timeout and the 20 second bound of the probe, no echo of the host, user, password or driver text in any answer or log, and no write path. It SHALL also say that a source entered as separate fields is encrypted by default for every host except `localhost`, `127.0.0.1` and `::1` (omitted `sslmode` is `require`, which encrypts but does not check the certificate), that those three local names default to plaintext, that an admin can choose `disable` for any host, and that a URL without `sslmode` is still plaintext. It SHALL keep pointing to `docs/release-checklist.md` for the gaps. The evidence cell of the row SHALL name the test files of the route.

#### Scenario: The row and the gap

- **WHEN** `docs/threat-model.md` is read
- **THEN** the forgery row and the "Not covered" list both name Test connection and the new limit, the default encryption rule and its local exception are stated, and every path in the evidence cell exists
