# oidc-real-provider Specification

## Purpose
TBD - created by archiving change add-release-hardening. Update Purpose after archive.

## Requirements

### Requirement: Sign-in is tested against a real identity provider

The repository SHALL have an integration test that runs `AUTH_MODE=oidc` against a Keycloak instance started from a digest-pinned image with an imported realm file. The realm file SHALL contain only test values and no value that is valid anywhere else. The test SHALL be skipped, with a message that names `OIDC_TEST_ISSUER`, when that variable is not set, and CI SHALL set it in a job of its own.

#### Scenario: Authorization code flow with PKCE

- **WHEN** the test signs in as a test user through the redirect to Keycloak, the login form and the callback
- **THEN** the service sets its session cookie, the session names that person, and the provider was asked for a code with a PKCE challenge

#### Scenario: Roles from the groups claim

- **WHEN** users in the groups mapped to `viewer`, `editor` and `admin` sign in
- **THEN** each gets that role, and a user in no group gets `OIDC_DEFAULT_ROLE`

#### Scenario: No access

- **WHEN** a user in no mapped group signs in and the default role is `none`
- **THEN** the service sets a session, and `GET /api/v1/session` with it answers `403` `no_access`

#### Scenario: Logout

- **WHEN** a signed-in test user signs out
- **THEN** the service clears the session cookie, and the API refuses a request that no longer carries it (the sealed session cannot be ended on the server before it expires; `docs/security.md` says so)

### Requirement: The docs say what was tested

`docs/security.md` SHALL state that OIDC is tested against the in-process issuer and against one real provider (Keycloak, with the pinned version), and SHALL name the providers that are not tested.

#### Scenario: Claim matches the tests

- **WHEN** `docs/security.md` is read
- **THEN** it names Keycloak and the pinned version, and says other providers are untested
