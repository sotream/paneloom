## ADDED Requirements

### Requirement: The MySQL source type tile

`SOURCE_TYPES` SHALL have a `mysql` entry with the `DatabaseIcon` and the label "MySQL", so that a `SourceCard` of type `mysql` shows the database icon in its tile and `sourceTypeLabel("mysql")` is "MySQL". A type that is not in `SOURCE_TYPES` keeps the database icon and its own name.

#### Scenario: A MySQL card

- **WHEN** a `SourceCard` is rendered with `type="mysql"`
- **THEN** its tile holds the database icon and `sourceTypeLabel("mysql")` returns "MySQL"

#### Scenario: An unknown type

- **WHEN** a `SourceCard` is rendered with a type that is not in `SOURCE_TYPES`
- **THEN** it shows the database icon and the type's own name
