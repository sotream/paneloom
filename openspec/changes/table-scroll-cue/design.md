## Context

Issue: https://github.com/sotream/paneloom/issues/1024 (the designer's issue is the approved decision).

The issue has no Decision / Why / Rejected blocks; its text, verbatim:

**What happened**

After "Show all" the table shows 6 rows, while the caption says "All 13 rows". The rest is reached by scrolling inside the widget, which is not visible: there is no scrollbar or edge cue, so it looks as if the table is cut.

**What you expected**

The table scrolls inside a fixed-height widget (the shared row height, #922), so the scroll has to be visible and the caption has to be true:
- the caption reads "6 of 13 rows" until the person reaches the end, then "All 13 rows";
- a soft fade over the bottom edge shows that more rows follow; it disappears at the end and never blocks clicks;
- a thin scrollbar is always visible, in its own track, so it does not cover cells;
- a table whose rows all fit shows no scrollbar and no fade.
Use the same ScrollArea (thin scrollbar, edge fade only when there is more to scroll) as in the SQL block issue, so tables, the query block and long lists behave the same.

## Decisions taken in the spec

- Replaces: the note "{n} of {n} rows" after "Show all" (`frontend-components` "Table sort and rows that fit") and the table view's fixed "All <n> rows".
- Plain CSS plus one scroll listener and a ResizeObserver; no dependency. The fade is `display`-toggled (no stylesheet uses opacity).
- "Rows in view" k is counted once from the top (rows whose bottom edge is inside the box); it stays while scrolling, as the issue words it.
- The SQL block keeps `scrollbar-gutter: auto`: it never scrolls vertically, so a stable gutter would only take width.
