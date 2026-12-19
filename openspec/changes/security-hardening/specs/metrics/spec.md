## ADDED Requirements

### Requirement: The metrics bind address

The metrics listener SHALL bind `METRICS_HOST` (an IP address; default the value of `HOST`). When the address is not loopback (`127.0.0.0/8`, `::1`), start-up SHALL log one `warn` line saying the port has no authentication and must stay inside the network, with no address in it. An invalid `METRICS_HOST` SHALL be a configuration error naming the variable. This amends "Endpoint": the listener is not tied to `HOST` only.

#### Scenario: Loopback

- **GIVEN** `METRICS_PORT=9464` and `METRICS_HOST=127.0.0.1`
- **WHEN** the service starts
- **THEN** `GET /metrics` works on `127.0.0.1:9464`, is refused on another interface address, and no warning is logged

#### Scenario: Default

- **GIVEN** `METRICS_PORT=9464`, `HOST` unset and `METRICS_HOST` unset
- **WHEN** the service starts
- **THEN** the metrics listener is on `0.0.0.0` and one warning is logged

#### Scenario: Bad value

- **WHEN** the service starts with `METRICS_HOST=localhost`
- **THEN** it stops with a configuration error naming `METRICS_HOST`
