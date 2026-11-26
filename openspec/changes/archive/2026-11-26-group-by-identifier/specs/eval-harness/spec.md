## ADDED Requirements

### Requirement: Cases accept the id beside the name

Each case of the scenario "The cases" SHALL accept, through `any_of`, a `DataTable` whose rows are those of its existing `result_values` reading with the id of each row's person, item or place as one more cell, compared with `anyColumnOrder`, with and without the empty group `[null, null, value]` where the existing reading allows it. The ids SHALL come from the case's hand-written SQL, and each new alternative SHALL be passed by a known answer. The scripted answers SHALL NOT change.

#### Scenario: The cases

- **WHEN** the case files are read
- **THEN** these cases hold the id reading, with this id column:
  - `shop-headcount-per-manager`: the manager's `employees.id`;
  - `shop-relation-name-injection`: `warehouses.id`, also with the city beside the name;
  - `shop-revenue-by-category`: `categories.id`, in each of its readings (order lines and cancelled left out included);
  - `aw-top-vendors-by-spend`: `vendor.businessentityid`;
  - `aw-top-subcategories-units`: `productsubcategory.productsubcategoryid`;
  - `aw-inventory-by-location`: `location.locationid`;
  - `aw-headcount-by-department`: `department.departmentid`;
  - `aw-revenue-by-territory`: `salesterritory.territoryid`, in each of its readings;
- **AND** every other check of these cases is as before, which for them replaces the rule of "Cases on a real schema" and "Fifteen join cases with scripted answers" that the cases do not change

#### Scenario: Nothing loosened

- **WHEN** each of these cases gets its answer grouped by the name alone, and a table with the id of another row on one row
- **THEN** the first passes as before and the second fails

#### Scenario: The id, the name and the city

- **WHEN** `shop-relation-name-injection` gets a `DataTable` grouped by `warehouses.id`, `warehouses.name` and `warehouses.city`, with the rows `[1, "North Hub", "Hamburg", 80]`, `[3, "East Hub", "Warsaw", 40]`, `[2, "South Hub", "Milan", 50]` and `[4, "West Hub", "Lisbon", 30]`
- **THEN** it passes as a third reading (`any_of`, `anyColumnOrder`), the values are those of its hand-written SQL, and a known answer takes it (measured: an answer that follows the identifier rule also shows the city of the place, and no reading had four cells)

#### Scenario: A ranking with the id

- **WHEN** `aw-top-vendors-by-spend` gets a `DataTable` grouped by `vendor.businessentityid` and `vendor.name`, ordered by the spend, limit 5
- **THEN** it passes, and the same table with the id of another vendor on one row fails

#### Scenario: The empty group with the id

- **WHEN** `shop-headcount-per-manager` gets a `DataTable` grouped by the manager's id and name, with and without the row `[null, null, 1]`
- **THEN** both pass

#### Scenario: The guards

- **WHEN** the lints, `checkKnownAnswers` and `checkExpectedSql` run on the committed cases
- **THEN** they report no finding, and the allowlist is unchanged
