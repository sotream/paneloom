## Context

`tabs-row-indicator` (merged, to be archived first) draws the selected state as `.pl-tabs__tab[aria-selected="true"]::after` and decided "No change to `Tabs.tsx`" (its design decision 6). **This change supersedes that note**: a single indicator that moves needs an element outside the tabs, so `Tabs.tsx` is edited.

## Decisions

1. **One indicator element** inside the tab list (`position: absolute; bottom: -1px; height: 2px; background: var(--color-accent-fill)`), not a `::after` per tab. The per-tab selected `::after` is removed. It is `aria-hidden` and not focusable; roles, roving tabindex, keys and ids stay.
2. **Position and width come from the selected tab** (its offset and width in the list), set as `transform: translateX()` and `width` (or equivalent) and animated together: `transition` over `var(--motion-duration-base)` with `var(--motion-ease-standard)`. Tabs of different widths therefore work. Re-measured when the selection, the items or the list size change.
3. **Retarget**: each selection change sets a new target; the browser transition restarts from the indicator's current computed position, so rapid ArrowLeft/ArrowRight presses follow without a jump.
4. **No first-render animation**: the first position is set before transitions are enabled (the transition applies only after the first measure).
5. **Reduced motion**: under `prefers-reduced-motion: reduce` position and width are not transitioned (the indicator jumps), and the indicator's `background-color` keeps the `motion-duration-fast` fade of `tabs-row-indicator`. The existing reduced-motion tests in `motion.css` cover the move properties.
6. The row's 1 px line, the 40 px tab, hover, label colours, focus ring and radius rules of `tabs-row-indicator` are unchanged. The bar still covers the line (bottom edge = the line's bottom edge).

## Risks

- A measured indicator needs a layout read in an effect; done once per selection and on resize, no per-frame work.
- `nav-count-badge` changes a tab's width when a count appears; the re-measure on items change covers it.
