## Decisions

**Source and Schema: shared or per widget, nothing in between.** `parts.source` (the name) and `parts.schema` (the schema lines joined by newlines) are added by the backend next to `widget`, which still ends with them. The composer prints them once when every copied widget has the same two values, and then removes that tail from each `widget`. If any widget differs, no widget is stripped and each keeps its own: one rule, no per-widget "same as above" logic. A failed widget does not count.

**Removal by the known tail.** The tail is rebuilt from `source` and `schema` (`\n\nSource: <source>\n\nSchema:\n<schema>`) and cut only if `widget` ends with it, so a changed server text leaves a repeat, never a lost line.

**Chosen filters.** The menu item already reads the chosen `{ filterId, value }` pairs; the label comes from the Filter widget of the record. They are worded as the server words applied ones ("Plan is Pro", "is one of", "has no value", "is from ... to ..."), from the value only, never a row. Used only when the server applied none to any widget.

**Opening.** `DASHBOARD_OPENING` in `dashboard-copy.ts`; `parts.opening` is no longer used by the dashboard text and stays in the route for compatibility.

**Spec base.** #213's change is not archived yet, so its "Dashboard Copy for AI" requirement is not in the living spec; the MODIFIED delta applies once it is.
