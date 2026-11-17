## Why

The designer's build review of 17 November lists defects and small divergences from decisions already taken. They need no new mockup. This change records the ones that touch spec text; the first batch of the review's quick wins is implemented with it.

## What changes

- Selection: the selected widget and the Ask AI scope chip are one state, cleared by the chip's ×, a click on the empty canvas or Escape; the `accent-wash` fill is only the "changed through the chat" highlight, apart from the shell's selected state. The app's own focus rings follow the ink ring of the design system.
- Browser autofill keeps the field tokens.
- A newly added source is washed once with `accent-wash` and the focus outline is `:focus-visible` only; "View data" is in the row only, not again in its menu.
- Upload CSV: a human Name from the file name ("Ariel product metrics"); the sandbox sentence is an `info` Notice; the currency field says it only formats ("Show money values in", "Formatting only, nothing is converted. You can change it later.").
- The Query tab's SQL wraps a long line.
- History: toggles of one field are merged (nothing for net zero) and an undo says what it took back ("Undo: unpinned "Title""); the Undo button is named the same way.
- Settings -> General: Theme is a `SegmentedControl`; the model reads "Claude Sonnet 5.5 · Anthropic" (from the server's answer) with a link to Data & privacy.
- The dashboard card's menu gains Rename and Duplicate (the existing `PUT` and `POST`; no new route).

Not changed: the inspector rule (beside the canvas only while the canvas keeps 960 px). The review asks to check it at 1280 px with the chat panel open; the existing scenario "A narrow desktop" says the inspector floats there. See the pull request for the numbers; the decision is the owner's.

## Impact

Capabilities `chat-panel`, `widget-inspector`, `source-screens`, `sources-screen`, `settings-screen`, `app-navigation`, `sql-display`, `form-components`. Frontend only: no API, no stored data and no design-system file changes.
