## ADDED Requirements

### Requirement: Model answers are checked without positions

This extends "Validator API and result shapes". `validateDashboard` and `validateWidget` SHALL take the option `positions: "order"`. With it, `layout_overlap` and `layout_out_of_bounds` SHALL NOT be reported; every other check runs as without it (the structure of `layout`, the sizes of "Sizes per component", the four rows of a LineChart with several measures, the pairing rule and everything that is not layout). Without the option, or with `positions: "grid"`, every check runs as before. The model package SHALL pass `positions: "order"` wherever it validates a model answer (`generate`, `repair`, a chat turn with outcome `changes` and its repair, `edit` and `edit-repair`), because the positions of an answer give only the order and the rows (`layout-rules` "A layout from the model" and "A widget added or changed later"). Every save that is not a model answer (`POST /dashboards`, `PUT /dashboards/:id`, `PUT /dashboards/:id/layout`) SHALL validate without it.

#### Scenario: An overlap in a model answer

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/2/layout` set to `{ "col": 0, "row": 3, "w": 6, "h": 3 }`
- **WHEN** `validateDashboard` is called with `positions: "order"`, and without it
- **THEN** the first result is `ok`, and the second has the `layout_overlap` issue

#### Scenario: Outside the grid

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/1/layout/col` set to `4`
- **WHEN** `validateDashboard` is called with `positions: "order"`
- **THEN** there is no `layout_out_of_bounds` issue

#### Scenario: Sizes still count

- **GIVEN** `EXAMPLE_DASHBOARD` with `/widgets/0/layout/h` set to `9`
- **WHEN** `validateDashboard` is called with `positions: "order"`
- **THEN** `errors` contains the `layout_too_large` issue

#### Scenario: A save by a person

- **WHEN** `PUT /api/v1/dashboards/:id` or `PUT .../layout` receives two widgets on the same cells
- **THEN** it is `422` `invalid_dashboard` with a `layout_overlap` issue
