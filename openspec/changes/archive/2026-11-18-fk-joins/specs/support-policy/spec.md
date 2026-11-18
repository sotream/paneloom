## ADDED Requirements

### Requirement: The support page says which sources can join

`docs/support.md` SHALL say that joins need foreign-key constraints that the database declares and that the service's role can read, that a source with none has no joins, that a CSV source has none, that joins are tested on the PostgreSQL versions the page lists for test sources, and that MySQL and MariaDB sources (InnoDB tables; MyISAM has no foreign keys) join from the release that lists them, with the same tested versions as their adapter. It SHALL say that the index hint and the suggested SQL are advice that the service never runs, and that a rollback to a release before this one needs the backup when a dashboard uses joins. A test SHALL keep the page and the conformance matrix in agreement as for the other supported versions.

#### Scenario: The sentences

- **WHEN** `docs/support.md` is read
- **THEN** it has the four statements above

#### Scenario: Agreement

- **WHEN** the support test runs
- **THEN** the versions on the page equal those of the images file and the CI matrix, as before
