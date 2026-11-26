# threat-model Specification

## Purpose
TBD - created by archiving change add-hardening-and-docs. Update Purpose after archive.

## Requirements

### Requirement: The threat model document

`docs/threat-model.md` SHALL describe the assets (source credentials, source data, the access token, stored dashboards, the audit log), the trust boundaries (browser to service, service to PostgreSQL sources, service to the model host, service to the internal store, the CSV sandbox), and a table of threats with the columns "Threat", "Control" and "Evidence". It SHALL contain a row for each of: hostile or invalid model output; prompt injection through data or schema; a write through a data source; SQL injection through widget queries; exposure of source credentials (storage, logs, DOM, errors); cross-site scripting through widget text; server-side request forgery through a source URL or the model host; a hostile CSV; guessing or timing attacks on the access token; use of a remote model without consent; denial through large results or slow queries; supply chain. Each "Evidence" cell SHALL name at least one repository path (a test file or a spec file) and every named path SHALL exist. The document SHALL have a section "Not covered" that lists the known gaps (no roles, no per-user limits, a single shared token, no rate limit) and refers to `docs/release-checklist.md`.

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has the three columns and a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved from the repository root
- **THEN** each path exists

#### Scenario: Gaps are stated

- **WHEN** the section "Not covered" is read
- **THEN** it names roles, per-user limits, the shared token and the missing rate limit

### Requirement: DNS rebinding and default credentials

`docs/threat-model.md` SHALL contain a row for DNS rebinding against a local or published instance and for default or placeholder credentials. Its "Control" cell SHALL name the Host check (`421` unless `Host` is the host of `PUBLIC_URL` or a loopback name; the probes are exempt), the refusal of placeholder and weak secrets at startup and the required Compose secrets, and its "Evidence" cell SHALL name existing files that test them.

#### Scenario: Row exists

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** a row mentions DNS rebinding, and every path in its "Evidence" cell exists

### Requirement: The threat model names the controls of the security small batch

`docs/threat-model.md` SHALL say, in the row for a write through a data source, that a source whose role can change data (`roleWritable`) is refused when it is connected (and not re-checked for stored sources); in the row for denial through slow queries, that a stalled source cannot hold a run longer than `QUERY_TIMEOUT` plus 20 seconds and that the client gives up on a server that stops answering; in the row for use of a remote model, that an API key is never sent over plain http to a remote host; in the row for budgets, that the model token budget reserves before a call and fails closed (`503` `budget_unavailable`) while the source query budget fails open; and in the row for the supply chain, that the CI job token is a header of the clone and fetch commands only and that the release age and the Dependabot cooldown are written down and tested. The evidence cells SHALL name the test files.

#### Scenario: Rows

- **WHEN** `docs/threat-model.md` is read
- **THEN** each of the five statements is present and the named test files exist

### Requirement: The probe is documented

`docs/threat-model.md` SHALL say, in the row for server-side request forgery and in "Not covered", that "Test connection" and "Connect PostgreSQL" connect to any host the admin names (the host of a URL and the `host` field are checked for syntax only, a Unix socket path is refused, and a loopback, private or link-local address is allowed), that the answer tells an admin whether a host answers, whether it speaks PostgreSQL and whether the credentials work (the reasons `host_unreachable`, `auth_failed`, `database_missing`), so an admin can map the network the service runs in, and which controls apply: the `admin` role, `RATE_LIMIT_SOURCE_TEST` (per actor and per replica) and `RATE_LIMIT_SOURCE_TEST_GLOBAL` (all actors, per replica), the 10 second connect timeout and the 20 second bound of the probe, the field form only on the test route, no echo of the host, user, password or driver text in any answer or log, and no write path. It SHALL say what stays open: the limits are per replica (the total is the number of replicas times the ceiling); a person who can sign in as admin can still probe at the ceiling's rate; the reason codes (`host_unreachable`, `auth_failed`, `database_missing`, `certificate_untrusted` and the rest) are an oracle that tells an admin what is at an address, by design, because the dialog needs them; `POST /sources` is bounded per actor only (it is not under the ceiling, so probes cannot block registration), so an admin with many tokens can use it as a slower probe, and a failed registration leaves no row; and the address policy is none. It SHALL keep pointing to `docs/release-checklist.md` for the gaps. The evidence cell of the row SHALL name the test files of the route.

#### Scenario: The row and the gap

- **WHEN** `docs/threat-model.md` is read
- **THEN** the forgery row and the "Not covered" list both name Test connection and both limits, say that the ceiling counts only the test route, say what the limits do not bound (replicas, the reason codes, `POST /sources` per actor), and every path in the evidence cell exists

### Requirement: The TLS choices are documented

`docs/threat-model.md` and `docs/security.md` SHALL say what each SSL mode protects against, for the connection from the service to a PostgreSQL source: `verify-full` (the default for every host but `localhost`, `127.0.0.1` and `::1`) keeps a passive observer and an attacker between the service and the database from reading the password and the data, and stops the attacker from posing as the server, because the certificate chain and the host name are checked; `no-verify` ("Encrypt without verifying") hides the traffic from a passive observer but does not stop a man-in-the-middle, who can read the password and the data; `disable` stops neither. They SHALL say that a CA certificate entered for a source is trusted for that source only and replaces the default authorities for it, that it is stored encrypted and never shown again, that a source made before this change keeps the connection it stored (a URL without `sslmode` connects without encryption) and has to be registered again to change it, that the URL form is checked like the fields (no password, no socket, no file parameters), and that the driver is told its TLS settings, user and password explicitly so the service's own `PG*` variables are never used for a source. The row "exposure of source credentials" SHALL name the TLS modes in its control cell.

#### Scenario: Modes in the document

- **WHEN** `docs/threat-model.md` and `docs/security.md` are read
- **THEN** each says that `verify-full` stops a man-in-the-middle and `no-verify` and `disable` do not, that the default is `verify-full` except for the three local names, and that a CA certificate is per source, encrypted and never returned

#### Scenario: Old sources

- **WHEN** the section on stored sources is read
- **THEN** it says that a source without `sslmode` in its stored URL connects without encryption and that registering it again with the fields gives the new default

### Requirement: Alerts, reports and outbound calls are in the threat model

`docs/threat-model.md` SHALL list "outbound webhook and SMTP relay" in its trust boundaries (a fifth and sixth place where the service talks to an address a person chose or to a mail relay) and SHALL add rows to its table of threats, each with a control and an evidence path that exists: server-side request forgery through a webhook destination (the environment allowlist, https only, no userinfo or query, no IP literal in any encoding, every resolved address vetted, IPv4-mapped forms, no redirect, time and size limits); DNS rebinding of a destination (one resolution per attempt, the connection pinned to a vetted address, re-check at every send); the service used as a spam relay or to flood one recipient (editor role, fixed templates, at most 10 recipients, the domain allowlist, the global and per-recipient budgets that fail closed); header injection through a job name, a title or a recipient (fields, not string joins, a control-character refusal, address syntax); the webhook secret, the sealed URL and the SMTP password (sealed with `SECRET_KEY` and the row id, shown once, never logged, the loss of `SECRET_KEY`); a replayed or forged webhook (HMAC-SHA256 over the timestamp, the delivery id and the body, a five-minute window for the receiver, the delivery id as the dedupe key, rotation with an overlap); cost amplification by schedules (the job and period limits, the run path's slots, budget, cost guard and deadline); a data leak by a notice (one typed notice, numbers and time buckets only, no table or bar chart source, hidden columns refused by the run path, a recipient and a destination chosen by an editor and an admin); a job that outlives its creator (the token-revoke pause, the admin list, the stated gap for OIDC people). The "Not covered" section SHALL say that an OIDC person who loses a role or leaves keeps their jobs until an admin pauses or deletes them, that the SMTP relay's own security and deliverability (SPF, DKIM, bounces) are the operator's, that an egress proxy is unsupported, and that the numbers of a report go to whoever is a recipient.

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved
- **THEN** each exists, and the evidence of the new rows names `packages/backend/test/webhook-ssrf.test.ts`, `packages/backend/test/webhook-send.integration.test.ts`, `packages/backend/test/webhook-signing.test.ts`, `packages/backend/test/email.test.ts`, `packages/backend/test/notice.test.ts`, `packages/backend/test/scheduler.integration.test.ts`, `packages/backend/test/alerts.test.ts` and `packages/backend/test/jobs-api.integration.test.ts` (the names of the test files of the implementation)

#### Scenario: Not covered

- **WHEN** the "Not covered" section is read
- **THEN** it has the four statements above

### Requirement: Joins are in the threat model

`docs/threat-model.md` SHALL add rows to its table of threats, each with a control and an evidence path that exists, and SHALL name the new data in its assets: the relation graph of a source (the table names, the constraint names and the key columns it reveals) is part of the source's schema, not secret from the people who can read the schema, and is never returned by an API. The rows SHALL be:

1. **SQL injection through a join identifier**: a table, column, schema or join name, an `as`, a `via`, or a constraint name carries SQL. Control: every identifier is an introspected name or an alias-pattern `as`, quoted by the dialect with the quote doubled; `via` and constraint names are matched, never written in SQL; the SQL check allows one join form; the hostile cases of the corpus. Evidence: `packages/data/test/compile-joins.test.ts`, `packages/data/test/spec-corpus.ts`, `packages/data/test/check-sql-joins.test.ts`.
2. **A hidden column leaks through a join**: through a joined column, a hidden key, a dashboard filter, an extra aggregate, Copy for AI, an export, an error message or the prompt. Control: the hidden flag is decided by the real table of each reference; a relation with a hidden key does not exist; the extras and the filters key by table; no message names a hidden column or an unusable relation. Evidence: `packages/data/test/join-hidden.test.ts`, `packages/backend/test/joins-hidden.integration.test.ts`, `packages/model/test/join-prompt.test.ts`.
3. **Cost amplification through joins**: a wide join, a many-to-many fan-out, a join without an index. Control: at most 4 joins and a depth of 3, `QUERY_MAX_JOINS`, only many-to-one joins along a unique key (a join never multiplies rows, no join without a key condition exists), the query cost guard on the joined statement and its extras, the timeout and the row cap. Evidence: `packages/data/test/resolve-joins.test.ts`, `packages/data/test/join-row-count.integration.test.ts`, `packages/backend/test/joins-cost-guard.integration.test.ts`.
4. **Disclosure of the foreign-key graph to someone who cannot see a table**: a constraint that points at a table or column the source's role cannot read, or one whose key is hidden. Control: a relation is read only when both tables and every key column are visible to the role and none is hidden; the schema route returns no relation; an error never says that a relation exists but cannot be used. Evidence: `packages/data/test/relations.integration.test.ts`, `packages/backend/test/joins-schema-route.integration.test.ts`.
5. **Suggested SQL is run, or is a pasted trap**: the text of `CREATE INDEX` or `CREATE VIEW` is executed by the service, or an identifier with a control character or a quote turns the pasted text into something else. Control: the suggestion builders import no connection and nothing sends their text anywhere; `assertSingleSelect` and the read-only layers refuse it; identifiers outside a conservative character set make no suggestion; the text is shown as text. Evidence: `packages/data/test/suggest.test.ts`, `packages/frontend/test/query-tab-hints.test.tsx`.

The "Not covered" section SHALL say that a relation name is part of the prompt only where two relations join the same pair of tables and that the existing "text in the data" row covers an injection through it (the name rule limits it to letters, digits, `_`, `$` and `-`).

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved
- **THEN** each exists (`packages/backend/test/docs.test.ts` fails otherwise), and the new rows name the files above

#### Scenario: The prompt injection note

- **WHEN** the "Not covered" section is read
- **THEN** it has the sentence about relation names

### Requirement: MySQL and MariaDB sources are in the threat model

`docs/threat-model.md` SHALL name MySQL and MariaDB sources in its trust boundary "service to a data source" and SHALL add rows to its table of threats, each with a control and an evidence path that exists: a write through a MySQL or MariaDB source (the five layers, and that the read-only transaction alone does not stop `INTO OUTFILE`, locks, user variables and temporary tables, so the SQL text check and the account check do); a hostile or compromised MySQL server that asks the client for a local file (the `LOCAL_FILES` flag removed, no `infileStreamFactory`, the test with a hostile server); the second SQL dialect in the SQL text check (the allow-list and its one test per class); a connection string that sets driver options (only `sslmode` is read, every other parameter is refused, the driver is given explicit options); and the supply chain row, which names `mysql2` and its direct dependencies. Its "Not covered" bullet on the probe SHALL say "PostgreSQL, MySQL or MariaDB host" and that the reasons also tell whether a host speaks the MySQL protocol and requires TLS. `docs/security.md` SHALL say that the five layers hold for MySQL and MariaDB with the differences above, that a MySQL or MariaDB account that can change data is refused with the grants it is refused for, and that the model sees the same things for every source type.

#### Scenario: Rows

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** it has a row for each threat above, and no cell of "Control" or "Evidence" is empty

#### Scenario: Evidence exists

- **WHEN** every repository path named in an "Evidence" cell is resolved
- **THEN** each exists, and the evidence of the new rows names `packages/data/test/mysql-readonly.integration.test.ts`, `packages/data/test/mysql-check-sql.test.ts`, `packages/data/test/mysql-hostile-server.test.ts`, `packages/data/test/mysql-grants.test.ts` and `packages/data/test/mysql-conformance.integration.test.ts` (the names of the test files of the implementation)

#### Scenario: The probe

- **WHEN** the "Not covered" section is read
- **THEN** the probe bullet says PostgreSQL, MySQL or MariaDB

### Requirement: The threat model covers per-resource access

This requirement extends the living `threat-model`. `docs/threat-model.md` SHALL have a row for each of: an IDOR on an id route; a listing endpoint; the relations metadata and the schema of a hidden source; distinct and filter values; version history and the chat thread; the export; alert and report payloads and recipients, including a job that outlives its creator's grant; escalation through grants; an oracle in the order of checks; a stale session; cross-resource inference (`sourceId`, source name, counts); a restricted source exposed through an open dashboard; `GET /settings`, which is accepted in writing and said so in "Not covered" (`redactColumns` is global and a `table.column` entry names a table). Each row SHALL name its control and a test file that reproduces it. "Not covered" SHALL state that a change of group membership at the provider takes effect at the next sign-in, that a job created through a group grant keeps running until the grant is deleted, and that a server-side session cannot be ended. The sentence that everyone who can sign in sees every dashboard SHALL be replaced by the statement of what `open` and `restricted` mean.

#### Scenario: Every row has a test

- **WHEN** the rows of this requirement are read
- **THEN** each names an existing test file, and the test names the threat

#### Scenario: The gaps are stated

- **WHEN** "Not covered" is read
- **THEN** it holds the three statements above
