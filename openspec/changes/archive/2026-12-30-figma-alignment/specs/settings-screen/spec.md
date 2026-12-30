## ADDED Requirements

### Requirement: The webhooks line while off

With webhooks off, the line of the Webhooks tab SHALL start "Alerts and reports can post to webhook addresses.", in place of "these addresses".

#### Scenario: Off

- **WHEN** `jobs.webhooks.available` is false
- **THEN** the line says "webhook addresses"
