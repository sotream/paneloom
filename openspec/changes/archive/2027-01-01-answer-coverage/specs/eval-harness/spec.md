## ADDED Requirements

### Requirement: Cases for the rows of an answer

The cases SHALL include chat questions where the options cover different rows (two bases of one measure) and where they do not (two measures). A check SHALL compare the filters of each option with the expected set of conditions, whatever the order of the options, and SHALL fail an option text that holds a number of rows. A question with no `rows` fails the first kind and passes the second.

#### Scenario: A mix of bases

- **WHEN** "What are the total sales?" is asked in the chat on the billing seed
- **THEN** the case passes when one option keeps `vat_included` true and another keeps it false

#### Scenario: A question about a measure

- **WHEN** the options are two measures
- **THEN** the case passes only with no `rows`
