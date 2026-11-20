## Decision

A widget's height is `h × 72 + (h − 1) × 16` px at any column count (the tokens `--layout-row-unit` and `--layout-gutter`). The column count sets the width only.

## Why this form

- At 12 columns the grid already gives this height: the widget spans `h` rows with `gap` between them.
- At 6 and 1 columns the grid uses `gridAutoRows: auto`, so the height comes from `minHeight`. That `minHeight` is the same formula, so the two modes agree.
- `minHeight` (not a fixed `height`) keeps the rule that a widget grows when its content is taller.

## Rejected

- Fixed heights per column mode: the widget would clip or leave a gap when the content changes.
- Keeping `h × 72` at 6 and 1 columns: the gutters are lost, and the widget is 48 px shorter than at 12 columns.
