## ADDED Requirements

### Requirement: The groups of the ID token travel with the session

This requirement extends the living `oidc-login`. `OIDC_GROUP_CLAIM` SHALL be optional, a claim name by the rule of `OIDC_ROLE_CLAIM` (1 to 100 characters of letters, digits and `_:./-`), default the value of `OIDC_ROLE_CLAIM`; anything else a configuration error that names the variable. The sealed session SHALL hold the groups as `resource-access` says and the bearer JWT path SHALL read them from the token on each request. A person with no group SHALL have an empty list, not an error. The role mapping (`OIDC_ROLE_MAP`, `OIDC_DEFAULT_ROLE`) SHALL be unchanged, and a person with the role `none` SHALL still get `403` `no_access` before any grant is looked at.

#### Scenario: A separate claim

- **GIVEN** `OIDC_ROLE_CLAIM=roles` and `OIDC_GROUP_CLAIM=teams`
- **WHEN** a person signs in with `roles=["editor"]` and `teams=["finance"]`
- **THEN** the role comes from `roles` and the groups are `["finance"]`

#### Scenario: Default claim

- **GIVEN** no `OIDC_GROUP_CLAIM`
- **WHEN** a person signs in with `groups=["eng","finance"]`
- **THEN** the groups are `["eng","finance"]`

#### Scenario: A bad claim name

- **WHEN** the service starts with `OIDC_GROUP_CLAIM` of 101 characters
- **THEN** it exits with a configuration error that names the variable
