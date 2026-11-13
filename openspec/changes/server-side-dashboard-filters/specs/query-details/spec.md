## ADDED Requirements

### Requirement: The Dashboard filter row

Query details SHALL keep showing the widget's own filters only. When the widget's last run result has `dashboardFilters.applied`, it SHALL show one more row "Dashboard filter" with the `text` of each applied filter, and SHALL NOT list skipped filters. The SQL shown SHALL be the SQL of that run.

#### Scenario: A filtered KPI

- **WHEN** a KPI was run with the plan filter "Pro" applied
- **THEN** Query details shows its own filters, a row "Dashboard filter: Plan is Pro", and the SQL with the condition

#### Scenario: No dashboard filter

- **WHEN** nothing was applied
- **THEN** there is no "Dashboard filter" row
