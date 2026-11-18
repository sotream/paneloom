## ADDED Requirements

### Requirement: Webhook URL and secret are sealed like a source credential

A webhook destination's URL and secret SHALL be stored only as `v1.<iv>.<data>` from the same AES-256-GCM sealing as a source's connection URL (`encryptSecret`), with the key from `SECRET_KEY` and the additional data `<destination id>:webhook-url` and `<destination id>:webhook-secret`, so a ciphertext moved to another row or column does not open. The previous secret of a rotation SHALL be sealed with `<destination id>:webhook-secret-prev` and discarded when its 24 hours end. The SMTP password SHALL come only from the environment (`SMTP_PASSWORD` or `_FILE`) and SHALL NOT be stored. No response, log line, audit entry, metric, error message or run record SHALL hold the URL, its path, the secret or the SMTP password. `docs/operations.md` ("Rotating secrets") SHALL say that a changed `SECRET_KEY` makes every destination unreadable (deliveries fail with `secret_unreadable`; the fix is to create the destination again or to rotate its secret after re-entering the URL), as it does for sources.

#### Scenario: A moved ciphertext

- **GIVEN** the `url_ciphertext` of destination A copied into the secret column of A
- **WHEN** a delivery is tried
- **THEN** it fails with `secret_unreadable`, and the log holds the destination id and no part of the value

#### Scenario: Another key

- **GIVEN** a destination created under one `SECRET_KEY` and the service restarted with another
- **WHEN** it is listed and a delivery is tried
- **THEN** the list still shows it, and the delivery fails with `secret_unreadable`
