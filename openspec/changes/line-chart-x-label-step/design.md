## Context

`xLabelPlan(n, left, right, box = 64)` tries steps k = 1, 2, 3, … and returns the first set (point 0, every k-th point, the last point) whose boxes do not overlap; a middle label that only touches the last box is dropped; for a plot narrower than two boxes only the first label shows.

## Decisions

1. The rule is the smallest step with no overlapping 64 px boxes; the first label (left-aligned at the plot's left edge) and the last (right-aligned at its right edge) are always shown when they fit side by side.

## Risks / Trade-offs

- None: this only corrects the wording.

## Open questions

- None.
