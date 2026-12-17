## Decisions

Source: designer's decision on https://github.com/sotream/paneloom/issues/1108 (no comments yet).

**Decision**
- The glyph of an `IdeaCard` and the icon of a `SourceChoiceCard` play their gesture once when the card is hovered or takes keyboard focus. Same rules as every other gesture: never when the cards appear (`playIdeaIn`), never on touch, still under reduced motion.
- `chart-line`, `table-2`, `file-text` and `database` use the gestures they already have.
- New: `hash` (HashIcon): the four strokes draw one after another, the two upright strokes first, then the two crossbars, like the sign being written.
- New: `chart-bar` (ChartBarIcon): the bars draw out from the axis one after another, as `chart-column` does, horizontally.
- The catalogue moves HashIcon and ChartBarIcon from `status` to `action`. The Motion / Icon gestures story shows both on the cards.
- In the chat summary rows (`ChatChangeRow`) the type icons stay still.

**Why**
- Both cards are buttons. The #543 rule is that every icon inside a control reacts. Today the gesture selector only covers IconButton, Button and MenuItem, so these cards were left out.
- All four idea glyphs then share one gesture, "the widget draws itself", which is what the card will do.

**Rejected**
- Gestures in the chat summary rows: a row starts nothing, and its hover already highlights the widget on the canvas. Motion in both places at once is noise.
- A hop or pulse for `hash`: it says nothing about a number being made, and it doesn't match the other three glyphs.

## Notes (implementation facts found at spec time)

- Selector today: every set 3 hover rule in `packages/design-system/src/styles/icon-motion.css` starts with `:is(.pl-icon-button, .pl-button, .pl-menu-item):is(:hover, :focus-visible):not(:disabled, [aria-disabled="true"]):not([data-quiet])`; the matching `animation: none` rules sit in the `prefers-reduced-motion` block. The cards are `.pl-idea` (`IdeaCard.tsx`) and `.pl-choice-card` (`SourceChoiceCard.tsx`), rules in `styles/start-cards.css`.
- Lucide 1.86 `hash` is four `line` elements (not `path`): child 1 `y=9` bar, child 2 `y=15` bar (both x 4..20, length 16), child 3 `10,3 -> 8,21` and child 4 `16,3 -> 14,21` (length 18.11). Rules must name `line`.
- Lucide `chart-bar`: child 1 axis `M3 3v16a2 2 0 0 0 2 2h16`, child 2 `M7 16h8` (8), child 3 `M7 11h12` (12), child 4 `M7 6h3` (3). Same lengths and child order as `chart-column`.
- Existing `chart-column` order and `--len` values are the template: child 4 (3.1) first, child 3 (12.1) after `var(--motion-stagger)`, child 2 (8.1) after `2 * stagger`, all `pl-gesture-draw`.
