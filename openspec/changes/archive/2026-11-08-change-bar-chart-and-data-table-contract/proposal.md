## Why

The designer's `BarChart` and `DataTable` (now in the design system) are built on a contract the catalog does not have yet. Her descriptions say what the model may choose and what the code computes:

- **BarChart**: one series of horizontal bars over one category, sorted by value or kept natural, folded into `Other` only for a measure that can be summed. Not for time (that is the line chart), not for more than one measure.
- **DataTable**: at most 8 columns, each with a label, a type, a priority and, for a delta, a polarity and the column it is compared with; a sort; a threshold. Which rows and columns fit is computed from the size.

The catalog today lets a bar chart have 1 to 4 measures, a time dimension, a `stacked` variant and a legend, and a table take a list of column aliases and a page size. The app also shows a bar chart with raw dates on the axis and a table with raw field names.

## What Changes

- **Dashboard version 2** with a migration from version 1 (the migration machinery exists and has none yet).
- **`BarChart`**: exactly one measure and one dimension without a time bucket, at most 50 categories. Props: `title`, `yFormat`, `categoryOrder` (`value_desc` default, `natural`), `summable` (default false), `top` (3 to 20). `variant` and `showLegend` are removed.
- **`DataTable`**: `columns` becomes a required list of 1 to 8 objects `{ field, label, type, priority, polarity?, previous? }`, plus optional `sort` and `threshold`. `pageSize` is removed.
- **Migration 1 to 2**: a bar chart over a time dimension becomes a line chart; a bar chart with several measures keeps the first; a table's alias list becomes column objects derived from the query. Stored versions are not rewritten; they are migrated when read.
- **The model-facing text** (`usage` of both components) describes the new contract.

## Capabilities

### New Capabilities

- `bar-chart-contract`: the BarChart props and data rules.
- `data-table-contract`: the DataTable column, sort and threshold props.
- `dashboard-migration`: version 2 and its migration.

### Modified Capabilities

None.

## Impact

- `packages/catalog` (props, rules, `usage`, the migration, `DASHBOARD_VERSION`, generated schemas, fixtures), `packages/model` (nothing in code; the prompt carries `usage`), `packages/evals` (the scripted answers and cases that use these components), `packages/backend` (read-time migration; tests), `docs/catalog.md`, `docs/model.md`, `CHANGELOG.md`.
- The prompt changes because `usage` is part of it. By the rule in `docs/model.md` this change MUST NOT be merged until a measured before-and-after run on the eval suite (at least 5 repeats, owner's key) shows no drop in any case.
- The frontend does not change here: its own bar chart and table keep working for the old shapes until the swap change reads the new props.

## Out of scope

- Vertical bars, several series per category, negative values (the designer lists them as later variants).
- The `Other` folding and the column fitting themselves (they are code in the design system).
- The frontend swap.
