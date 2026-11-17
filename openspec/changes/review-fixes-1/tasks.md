## 1. Canvas and chat

- [x] 1.1 One selection state for the card and the chip; the chip's ×, a click on the empty canvas and Escape clear it and close the inspector
- [x] 1.2 The selected card is the shell's own selected state; the fill `accent-wash` is the chat highlight only (no change to the shell)

## 2. Forms and Sources

- [x] 2.1 Autofill keeps the field tokens (`ui.css`)
- [x] 2.2 A new source is washed once; focus outline for `:focus-visible` only; "View data" once
- [x] 2.3 Upload CSV: human Name (`source-name.ts`), info Notice, currency copy

## 3. Inspector

- [x] 3.1 A long SQL line wraps
- [x] 3.2 History rows merged (`historyRows`), the undo names what it took back, the Undo button name starts in lower case after the colon

## 4. Settings and Dashboards

- [x] 4.1 Theme as a `SegmentedControl`; the model label from the server's answer (`model-name.ts`) with the link to Data & privacy
- [x] 4.2 Rename and Duplicate in the card's menu

## 5. Tests and docs

- [x] 5.1 Frontend tests for each item; unit tests for `nameFromFile`, `modelLabel` and `historyRows`
- [x] 5.2 `docs/ui.md`, `CHANGELOG.md`
