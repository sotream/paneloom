## ADDED Requirements

### Requirement: The quick start generates the passwords once

The quick start line in `README.md`, `docs/install.md`, `docs/deploy-guide.md` and `deploy/README.md` SHALL write the token, the key and the three passwords to `deploy/.env` once, only when the file does not exist (`openssl rand -hex 16` for a password). The docs SHALL say that an older install keeps its old passwords in the volume: put them in `deploy/.env`, or use `ALTER ROLE`. This replaces the dev-only defaults of "A complete Compose quick start".

#### Scenario: Second run keeps the file

- **GIVEN** `deploy/.env` exists
- **WHEN** the line is run again
- **THEN** the file is unchanged

#### Scenario: An old install

- **WHEN** `deploy/README.md` is read
- **THEN** it names the three variables and both ways to continue
