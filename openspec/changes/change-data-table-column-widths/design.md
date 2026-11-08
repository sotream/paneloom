## Decisions

- **One pure function.** `columnWidths(columns, rows, width)` returns the shown columns, a width in px for each, and the hidden count. The component only renders it, so the layout is tested without a browser.
- **Width of a content column** = the longest of the header label (plus 20 px for the sort arrow) and the formatted values of the rows shown, estimated at 7 px per character (Geist 12 px with tabular figures), plus 16 px of padding, clamped to 72 to 120 px. It is an estimate, not a measurement: measuring text needs a browser and would make the layout depend on font loading. If the estimate is short by a few pixels the cell truncates with an ellipsis and the full value is in the Tooltip, as it already does.
- **Text columns.** The remaining width, after the content columns, is shared by weight: the first text column weighs 2, every other weighs 1, and each is at least 120 px. A text column never goes below 120 px.
- **Fitting.** The columns fit when the content columns plus 120 px for each text column are not wider than the width. When they do not, columns are dropped as in the existing rule: priority 3 first, then 2, the rightmost first, never priority 1, and at most 8. When only priority 1 columns are left and they still do not fit, the table keeps them at their minimums and the widget clips it; this is rare and is not solved by shrinking below the minimums.
- **Few columns.** Spare width goes to the text columns by the same weights. If there is no text column, the first column takes it, so the table always fills the width.
- **Measuring.** The component takes `width`; when it is not given it measures its container with `ResizeObserver` and lays out again when the container changes. Where `ResizeObserver` is missing (tests) it shows all columns at their minimum widths.
- **`muted` is removed.** The contract has no field that says a column is secondary, so the model could not choose it and the code cannot know it. It can return when the contract gets such a field. Stories and tests that use `muted` change to `text`.

## Open questions

- For the designer: 7 px per character is an estimate for Geist 12 px. If her columns look too tight or too loose, one constant changes.
- For the designer: when a table has no text column the first column takes the spare width. Is that what she wants, or should the table be narrower than the widget?
