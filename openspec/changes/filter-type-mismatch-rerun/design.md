## Context

`structuralSkips(info)` keeps `column_not_in_table` and `column_hidden` as sticky skips; `type_mismatch` is not sticky. The server converts the value to the column's type on every run (a `number` column takes a finite number, a `boolean` column `true` or `false`, a `date` or `timestamp` column only a date range), so the same filter can be skipped for one value and applied for the next.

## Decisions

1. A skip is sticky (the widget is not re-run for that filter when its value changes) only when its reason cannot change with the value: `column_not_in_table`, `column_hidden`. `type_mismatch` is re-checked on every value change, so the widget is re-run. `not_a_target` widgets are never re-run for that filter.

## Risks / Trade-offs

- A widget skipped for `type_mismatch` costs one run per value change (still within the debounce, the four-at-a-time queue and the existing limits).

## Open questions

- None.
