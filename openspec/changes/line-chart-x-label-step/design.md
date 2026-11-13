## Context

`xLabelPlan(n, left, right, widths)` (a box per label: `labelWidth(text)` = the text's estimated width at 6.5 px a character plus an 8 px gap, at least 64 px) tries steps k = 1, 2, 3, … and returns the first set (point 0, every k-th point, the last point) whose boxes do not overlap; a middle label that only touches the last box is dropped; for a plot narrower than two boxes only the first label shows.

## Decisions

0. **Small size.** The frontend gives the design-system chart the small size (`size="4x3"`: one series, two ticks per axis, no legend or end labels) when the widget is at most 3 rows high (`layout.h <= 3`) or its measured body is under 110 px high; otherwise 6x4. Measured on the CRM seed at 1440 px: a 6x4 widget's chart box is about 150 px high and 676 px wide, a 4x3 widget's about 80 px high; the 252 px and 164 px of the design are the bodies of the whole widget content, before the toggle and the notes. Width keeps its rule: end labels from 560 px, a legend below.

1. The rule is the smallest step with no overlapping label boxes; the first label (left-aligned at the plot's left edge) and the last (right-aligned at its right edge) are always shown when they fit side by side.

## Risks / Trade-offs

- None: this only corrects the wording.

## Open questions

- None.
