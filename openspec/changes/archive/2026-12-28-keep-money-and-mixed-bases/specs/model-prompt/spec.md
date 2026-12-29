## ADDED Requirements

### Requirement: Negative money stays in

Over item 2 of 'The prompt uses row counts, repeated identifiers and negative values', the rule SHALL NOT list a price or an amount paid among columns that cannot be below 0. It SHALL say that negative money (a return, a refund) stays in, with an assumption that negative values are included, unless the person asks to leave them out. Durations, ages, quantities and counts are filtered as before. The rule and its example SHALL call the dropped negative values "excluded".

#### Scenario: Sales with returns

- **WHEN** "total sales" is asked of an `amount` column that lists `hasNegative`
- **THEN** the query has no filter on `amount` and an assumption says negative values are included

### Requirement: No cleaning filter without negative values

The data-check rule SHALL say that a column that does not list `hasNegative` gets no filter against negative values and no assumption about them.

#### Scenario: First response time

- **WHEN** "average first response time by channel" is asked and the column has no `hasNegative`
- **THEN** the query has no filter on `first_response_minutes`

### Requirement: The prompt asks about two bases of one measure

The ask rules SHALL also ask when a column says that a sum or average would mix two bases (tax included or not, more than one currency) and the request names none. The options are the bases. A unit that converts by a fixed factor is still not such a case. A request that names a basis is answered.

#### Scenario: VAT flag

- **WHEN** "total sales" is asked of a table with `amount` and `vat_included`
- **THEN** the answer is a clarification whose options are with VAT and without VAT

### Requirement: A mix built anyway is low confidence

The shared widget rules SHALL say that a widget which still mixes two bases (no question allowed, or a repair or edit) has `confidence` below 0.6 and that its first assumption names the mix.

#### Scenario: An edit

- **WHEN** an edit builds a sum over amounts with and without VAT
- **THEN** its confidence is below 0.6 and its first assumption says the amounts mix VAT included and not

### Requirement: No sentence says all when rows are filtered

The shared rules SHALL say that when a query filters rows, no title, assumption, question or chat "text" says it covers all of them ("over all invoices"); it says which rows are counted. The prompt versions of every family SHALL change.

#### Scenario: A filtered total

- **WHEN** the query filters rows and the model writes its assumptions and chat text
- **THEN** none says "all invoices" or "every invoice"

### Requirement: The assumption names the table taken

When another table could also answer the request, the rule for `assumptions` SHALL ask the model to say which one was taken, by the full name of its table in words.

#### Scenario: Two kinds of order

- **WHEN** "Orders by status" is asked of a source with sales orders and purchase orders and the model picks one
- **THEN** an assumption says which kind of order was counted

### Requirement: A unit column is grouped, not asked about

For a column that only gives the unit of one quantity that converts by a fixed factor, the rule SHALL tell the model not to ask, and to answer and group by that column as well.

#### Scenario: Targets in hours or minutes

- **WHEN** "What is the SLA target per priority?" is asked of targets with a unit column of hours and minutes
- **THEN** the answer is grouped by priority and by the unit, and nothing is asked
