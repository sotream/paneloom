## Where the order is decided

The compiler's `ORDER BY` is the widget's `orderBy` and nothing else. The screen reorders: only a BarChart does (`barChartModel`: `foldOther` sorts largest first; `categoryOrder` `natural` sorts the category naturally, in the direction of an `orderBy` on the category, and keeps the rows' order when the `orderBy` is on the measure). A DataTable's initial `props.sort` and a person's sort are view state and are not applied to the file (unchanged: a person's sort does not affect the file). Other widgets show the query's order.

The run must not change, so the export reorders the rows in `buildTable`, after the run, by `displayOrder(widget, columns, rows)`. The natural-order comparators (`compareText`, `compareNatural`, `naturalSort`) moved to `@paneloom/catalog` (the frontend takes them from the zod-free entry `@paneloom/catalog/display-order`); the design system keeps its own `foldOther`, whose largest-first rule `displayOrder` mirrors with the same stable sort (the tests pin both to the same cases). Sorts are stable, so ties keep the query's order; a value that is not a number sorts last.

A BarChart's `top` folding into "Other" still does not affect the file.
