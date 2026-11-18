## ADDED Requirements

### Requirement: The scheduler starts after the store and stops on SIGTERM

The scheduler SHALL start only after the store answered and `AUTO_MIGRATE` (if set) has run, and not once shutdown has begun. On SIGTERM or SIGINT it SHALL follow `job-scheduler` ("The scheduler stops with the service"): stop claiming, finish within `SHUTDOWN_TIMEOUT`, abort the rest, release its leases, and count its running fires and sends with the in-flight requests that decide when the process exits 0. `/readyz` SHALL NOT depend on the scheduler (a replica with the scheduler stopped is still ready), and `/livez` SHALL NOT.

#### Scenario: Order

- **GIVEN** a store that is unreachable at start
- **WHEN** the service starts and the store comes back
- **THEN** no job is claimed before `started` is logged

#### Scenario: Exit

- **GIVEN** a running fire
- **WHEN** SIGTERM arrives
- **THEN** the process exits 0 after the fire commits and the pools close, and within `SHUTDOWN_TIMEOUT` otherwise
