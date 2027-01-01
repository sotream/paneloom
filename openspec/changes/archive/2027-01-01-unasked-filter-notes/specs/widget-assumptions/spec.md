## ADDED Requirements

### Requirement: No line says all dates when the query filters rows

When a widget's query has a filter, a stored assumption that only says that no period was named and all dates are covered SHALL NOT be shown in Choices, in the chat or in Copy for AI. It is such a sentence when it starts with "No period", "No date" or "All dates" and says "all". A sentence that also says something else stays. The stored document SHALL NOT change.

#### Scenario: A filtered total

- **WHEN** a widget filters `vat_included` and has the assumption "No period is named, so all dates are covered."
- **THEN** Choices does not show it and shows the other assumptions

#### Scenario: No filter

- **WHEN** the query has no filter
- **THEN** the sentence shows as written

#### Scenario: A sentence with the measure in it

- **WHEN** the assumption is "Sales is the sum of amount over all dates."
- **THEN** it shows as written
