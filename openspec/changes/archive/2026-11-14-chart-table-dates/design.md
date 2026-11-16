## Context

`ChartTable` (line chart) and `allRowsModel` (bar chart table) both write a dimension cell with `categoryText` → `formatCell` → `formatBucket`, which returns `YYYY-MM-DD` (`YYYY-MM-DD HH:00` for hours). The chart's axis uses `xLabel` and the tooltip `titleOf` (`line-model.ts`).

## Decisions

1. One small wrapper over the existing formatters, `bucketDate(iso, bucket)`, next to them: `titleOf(iso, "hour", true)` for an hour bucket, otherwise `xLabel(iso, bucket, true)`. `xLabel` with the year already gives the wanted text for day and week ("1 Dec 2025", a week by its start day, not the tooltip's "Week of …"), month ("Dec 2025"), quarter ("Q4 2025") and year ("2025"). It is a choice between two existing functions, not a new format.
2. The year is always written in a table: a table has no axis to carry it, and rows can be read alone.
3. Both chart tables call it for a dimension that has a bucket and an ISO value; a blank value keeps `categoryText`'s "(No <label>)" and a value that is not ISO stays as text. `formatCell`/`formatBucket` are not changed, so the `DataTable` widget and the Query tab keep the ISO text.
4. The bar chart's table column keeps `type: "date"` for alignment; its cell text is the formatted string.

## Risks / Trade-offs

- A table sorted by date as text would no longer sort chronologically; the chart tables have no sort, so this does not arise.
- The ISO date is no longer visible in the chart table; the exact value is in the inspector's Query tab.
