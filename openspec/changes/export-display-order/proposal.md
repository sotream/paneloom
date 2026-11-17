## Why

The CSV of the widget "Leads by stage" came in database order (lost, qualified, won, ...) while the chart shows the bars largest first. `widget-data-export` says the file holds the rows "in the order the query returns (`orderBy`)", but the screen does not show that order: a BarChart sorts by value (`categoryOrder` `value_desc`, the default) or by the natural order of its category (`natural`). The file must follow the order the widget displays.

The tester also found two slips in the merged `widget-data-export` text, which a merged change cannot edit: a bad filter body is `400 invalid_filters` (as in the run route), not `invalid_request`; and the cost guard writes audit status `refused` for an export, which the audit delta omits.

## What Changes

- **Display order.** The export writes the rows in the order the widget shows them. The rule lives in one function, `displayOrder` in `@paneloom/catalog`, used by the export and by the frontend's natural-order and largest-first rules (`naturalSort`, `largestFirst`), so the two cannot drift. The compiled SQL does not change.
- **Spec corrections (spec only; the code already does this).** `400 invalid_filters` for a bad filter body or filter ids; audit status `refused` for an export.

## Capabilities

### Modified Capabilities

- `widget-export`: the row order; the `400` code of a bad filter body.
- `audit-log`: the statuses of an export entry.
- `widget-inspector`: the sentence of a cost-guard refusal in the Export data section (spec catch-up; #263 does it).
