# catalog-validator Specification

## Purpose
TBD - created by archiving change designer-round-6. Update Purpose after archive.

## Requirements

### Requirement: A categorical Filter needs a column of at most 50 values

`validateDashboard` with a schema SHALL report `filter_too_many_values` for a `Filter` whose `control` is `select` or `multiselect` and whose column the schema says has more than 50 distinct values (`distinct`, or, when the server settled the ambiguous band by an exact bounded count of at most 5 s, that count). The issue SHALL name the column and the count. A column whose count is unknown, a `date_range` Filter, and a Filter that already exists in a stored dashboard (which is not re-validated) SHALL NOT be reported.

#### Scenario: Too many values

- **WHEN** a generated dashboard has a `select` Filter on a column with about 312 distinct values
- **THEN** validation reports `filter_too_many_values` and the repair retry asks the model to leave the Filter out

#### Scenario: Few values

- **WHEN** the column has 6 distinct values
- **THEN** nothing is reported

#### Scenario: Unknown

- **WHEN** the column has no count and the exact count timed out
- **THEN** nothing is reported
