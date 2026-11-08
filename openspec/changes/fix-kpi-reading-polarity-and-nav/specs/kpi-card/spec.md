## ADDED Requirements

### Requirement: Optional polarity

The `KpiCard` props SHALL accept an optional `polarity` with the values `higher_is_better`, `lower_is_better` and `neutral`. Any other value SHALL be rejected. A dashboard without it SHALL stay valid at the same version.

#### Scenario: A valid value

- **WHEN** a KpiCard has `polarity` `higher_is_better`
- **THEN** the widget validates

#### Scenario: An unknown value

- **WHEN** a KpiCard has `polarity` `good`
- **THEN** validation fails with the path of the prop

#### Scenario: A stored dashboard

- **WHEN** a dashboard saved before this change is validated
- **THEN** it is still valid at version 1
