## Decisions

- Stored, not derived: the dashboard no longer has the widgets once the removal is applied, so the type is written with the message (the designer's decision).
- The type is read from the dashboard document the route already loads for the titles, at the time the answer is stored. `ChatResult` and the model package do not change.
- Older proposals are returned as stored. The panel's fallback is the one the change rows use: stored type, else the widget on the shown dashboard, else none.
- `repaired` is not touched: it stays on every outcome. Which answers show the line is a panel rule, recorded now so the redesign follows it; today nothing is drawn.
