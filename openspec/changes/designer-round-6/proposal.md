## Why

The designer answered round 6 on filter lists. A cut list must show the first values alphabetically, not the first ones the database happened to return; "natural order" must mean one thing for a filter and for a bar chart; and a categorical filter on a column with hundreds of values is a bad control, so the model should not build one. This delta replaces parts of `filter-values-limit` (the note and the `valuesTotal` fact) and adds the rest.

## What Changes

- **a. A Filter's run is ordered and cut honestly.** It always compiles with `ORDER BY <its dimension> ASC` and one extra row (`LIMIT limit + 1`); more rows than the limit means the list is cut, the extra row is dropped, and the result says `truncated`. The extra count query and `valuesTotal` of `filter-values-limit` go. The note becomes "Showing first 50 values, A–Z", on its own row under a divider.
- **b. One natural order.** An enum column sorts in its enum order (introspection reads `pg_enum.enumsortorder`), other columns alphabetically (numbers by size, dates chronologically, case ignored). The filter lists and the bar chart's "Natural order" use the same rule, applied in the renderer.
- **c. A contract rule for the AI (needs the owner's OK and a cost cap before it is built).** A `select` or `multiselect` Filter only on a column with at most 50 distinct values; otherwise no Filter, and the answer says so. The validator checks it from a distinct-value count of the schema; the prompt tells the model.
- **d.** The label stays inside the Select field: no change, recorded in the docs.

## Capabilities

### Modified Capabilities

- `widget-run`, `filter-controls`, `canvas` (from `filter-components`, `designer-round-5`, `filter-values-limit`).
- `schema-introspection` (enum order, distinct counts), `catalog-validator` (the 50-value rule), `model-prompt` (the rule, and the schema's count).

## Impact

`packages/data` (introspection, `ResultColumn`), `packages/backend` (`dashboards.ts`, `run-extras.ts`), `packages/design-system` (note text), `packages/frontend` (value order, bar chart, filter lists), `packages/catalog` (validator), `packages/model` (prompt, schema text), `packages/evals` (cases), docs, CHANGELOG. Part c changes the prompt and needs a billed eval run: see design.md for the estimate; nothing in c is built before the owner agrees to it.

## Out of scope

- Search in a filter list. Changing the eval seeds (`stage` in the crm seed is text, not an enum). The date range control.
