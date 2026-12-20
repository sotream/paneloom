## ADDED Requirements

### Requirement: SECRET_KEY_PREVIOUS

The service SHALL read the optional `SECRET_KEY_PREVIOUS` (secret, also `SECRET_KEY_PREVIOUS_FILE` as in "Secrets from files") for `serve` and `rekey`: the key that decrypts values sealed before a rotation. An empty value SHALL count as unset. The start SHALL fail, naming the variable and never the value, for a value that is not 64 hex characters or base64 of 32 bytes, a weak one (as for `SECRET_KEY`) or one equal to `SECRET_KEY`. `docs/configuration.md` SHALL list it.

#### Scenario: Refused

- **WHEN** it is set to `x`, to a weak key and to the value of `SECRET_KEY` in turn
- **THEN** each start fails naming `SECRET_KEY_PREVIOUS` and the output holds no value

#### Scenario: Optional

- **WHEN** it is unset, empty, or a valid key different from `SECRET_KEY`
- **THEN** the service starts, and a stored value that opens with neither key does not stop it
