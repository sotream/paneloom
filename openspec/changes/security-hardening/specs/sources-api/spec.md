## ADDED Requirements

### Requirement: The host of a source is vetted

A source connection (`POST /api/v1/sources/test`, `POST /api/v1/sources`, any route that changes it, and pool creation) SHALL be refused before any connection when the host, literal or resolved, has a metadata (`169.254.169.254`, `fd00:ec2::254`, `100.100.100.200`), link-local, unspecified, multicast or reserved address. The answer SHALL be `422` `source_host_blocked`, one fixed message, no `reason`. Loopback, private and public hosts stay allowed.

#### Scenario: Metadata and link-local

- **WHEN** an admin tests hosts `169.254.169.254`, `[fd00:ec2::254]`, `169.254.1.1` and a name that resolves to `169.254.169.254`
- **THEN** each is `422` `source_host_blocked`, the same body, and no connection was made

#### Scenario: Private hosts stay allowed

- **WHEN** an admin tests `127.0.0.1`, `10.0.0.5` and `postgres` (resolving to `172.18.0.2`) with a working database behind
- **THEN** none is `source_host_blocked`

### Requirement: SOURCE_ALLOWED_NETWORKS narrows the hosts of sources

When `SOURCE_ALLOWED_NETWORKS` (a comma list of CIDR ranges or addresses) is set, a source host SHALL be accepted only when every address it resolves to lies in one entry, else `422` `source_host_blocked`. Unset means no narrowing. An entry that is not a CIDR or address, or that holds a metadata address, SHALL be a configuration error naming the variable.

#### Scenario: Narrowed

- **GIVEN** `SOURCE_ALLOWED_NETWORKS=10.1.0.0/16`
- **WHEN** an admin tests `10.1.2.3`, `10.2.0.1` and `203.0.113.5`
- **THEN** the first is not `source_host_blocked`; the others are

#### Scenario: Bad entry

- **WHEN** the service starts with `SOURCE_ALLOWED_NETWORKS=169.254.0.0/16`, and with `=ten`
- **THEN** both stop with a configuration error naming `SOURCE_ALLOWED_NETWORKS`

### Requirement: Settings show the model target to an admin only

`model.target` of `GET` and `PUT /api/v1/settings` SHALL be present for the `admin` role only. For `viewer` and `editor` the key SHALL be absent; `provider`, `location` and the other `model` keys SHALL not change. This replaces "target" in the answer shape of "Settings" for those roles.

#### Scenario: Viewer

- **GIVEN** `OLLAMA_HOST=http://ollama:11434`
- **WHEN** a viewer and an editor call `GET /api/v1/settings`
- **THEN** `model` has `location` `"remote"` or `"local"` and no `target`, and the text `ollama:11434` is nowhere in the body

#### Scenario: Admin

- **WHEN** an admin calls `GET /api/v1/settings` and `PUT /api/v1/settings`
- **THEN** `model.target` is `ollama:11434` in both
