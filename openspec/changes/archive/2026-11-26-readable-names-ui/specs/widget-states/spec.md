## MODIFIED Requirements

### Requirement: The empty state names what was asked and what the data holds

When a widget's run returns no rows, the shell SHALL be in the existing `empty` state, with a title that names the condition: `No <noun>` (the table name with underscores as spaces), then ` from <a> to <b>` (or ` on <date>`) for the query's period in the short date wording, then ` where <condition>` and ` and <condition>` for the other conditions in readable words (`readable-names`), at most two and then ` and more`. Its subline SHALL read `Data covers <range>` at month granularity when the run result has `dataBounds` with a minimum and a maximum, and SHALL be absent otherwise. Its action SHALL read "Change period" and SHALL be offered only when the query has a period. A result narrowed to no rows by a dashboard filter SHALL NOT use this state.

#### Scenario: A period with nothing in it

- **WHEN** a query on `leads` has the period 2025-02-01 to 2025-02-28 and returns no rows, and the table's data runs from January to March 2026
- **THEN** the title is "No leads from 1 to 28 Feb 2025", the subline is "Data covers Jan–Mar 2026" and the action is "Change period"

#### Scenario: A filter and no period

- **WHEN** the query has only the filter stage is won and returns no rows
- **THEN** the title is "No leads where stage is won", there is no subline and no action

#### Scenario: Date wording

- **WHEN** the period is 1 January 2025 to 28 February 2026, or 1 to 28 February 2025
- **THEN** the title reads "from 1 Jan 2025 to 28 Feb 2026" or "from 1 to 28 Feb 2025"

#### Scenario: A key with underscores in the condition

- **WHEN** the query on `leads` has only the filter `lead_source` is `Web`, and then only the filter `customer_id` is `42`, and returns no rows
- **THEN** the title is "No leads where lead source is Web", and then "No leads where Customer ID is 42"

#### Scenario: A joined field in the condition

- **WHEN** the query on `orders` joins `customers` and has only the filter `region` of `customers` is `EU`, and returns no rows
- **THEN** the title is "No orders where region (customers) is EU", never "customers.region"
