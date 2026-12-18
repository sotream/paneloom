## ADDED Requirements

### Requirement: A share of a total

A share of a total in a note ("40% of total") SHALL be written in whole percent with en-US grouping and no unit. A share above 0 that rounds to 0 SHALL read "<1%". A share below 100% that rounds to 100 SHALL read "99%". Exactly 100% reads "100%". It SHALL be computed by code from the query result and never by the model.

#### Scenario: Ordinary shares

- **WHEN** the shown categories make 6 of 15 equal values
- **THEN** the share reads "40%"

#### Scenario: A tiny share

- **WHEN** the share is 0.3%
- **THEN** it reads "<1%"

#### Scenario: Nearly all

- **WHEN** the share is 99.7%
- **THEN** it reads "99%"

#### Scenario: All

- **WHEN** the rest sums to 0
- **THEN** it reads "100%"
