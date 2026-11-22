## ADDED Requirements

### Requirement: The tables considered are in the answer

This requirement extends "Generate" and "Point edit". When the model layer's result carries `selection` (`table-selection`), the `200` body of `POST /api/v1/generate` and of the point edit route SHALL carry it unchanged as `selection: { via, tables, total }` for every status. Without it the key SHALL be absent, and the body is as before. The model calls of a generation with selection are the selection call and the calls of step 2. The rule that no call carries data other than the request text, the schema of the source and (only when the setting allows) sample values SHALL hold for both.

#### Scenario: A large source

- **GIVEN** a source of 120 tables and a fake model whose first answer is `{"tables":["t_097"]}` and whose second is a valid dashboard on `t_097`
- **WHEN** `POST /api/v1/generate` is sent
- **THEN** the body has `status` `"ok"` and `selection` `{ via: "model", tables: [...], total: 120 }` whose `tables` starts with `"t_097"`, and the fake received 2 requests

#### Scenario: A small source

- **WHEN** the generation of the scenario "Generate" runs
- **THEN** the body has no `selection` and the fake received 1 request
