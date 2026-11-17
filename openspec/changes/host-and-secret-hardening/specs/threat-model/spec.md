## ADDED Requirements

### Requirement: DNS rebinding and default credentials

`docs/threat-model.md` SHALL contain a row for DNS rebinding against a local or published instance and for default or placeholder credentials. Its "Control" cell SHALL name the Host check (`421` unless `Host` is the host of `PUBLIC_URL` or a loopback name; the probes are exempt), the refusal of placeholder and weak secrets at startup and the required Compose secrets, and its "Evidence" cell SHALL name existing files that test them.

#### Scenario: Row exists

- **WHEN** the table of `docs/threat-model.md` is parsed
- **THEN** a row mentions DNS rebinding, and every path in its "Evidence" cell exists
