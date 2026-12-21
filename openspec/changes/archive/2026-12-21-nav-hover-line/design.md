## Context

Source: https://github.com/sotream/paneloom/issues/1206 (designer). Her blocks are copied as written.

## Decisions

**Context**
`NavItem` changes only its text colour on hover (`text-muted` → `text-default`, both dark, 8.4:1 → 16.5:1), with no fill. The page tab's hover fill is `surface-hover` (#f0e7dc) on `surface-canvas` (#f5eee7): about 1.06:1, so it is hard to see.

**Decision**
- Hover on a `NavItem` and on a page tab: `surface-hover` fill over the full height, no radius (as the tabs have now), plus a 2 px line in `border-strong` on the item's bottom edge. The text colour change stays.
- The current link and the selected tab keep the accent line; it covers the hover line.
- The line uses the same hover transition as the colour, and it appears without a move under reduced motion.
- Focus ring and `aria-current` do not change.
- Light and dark; no new tokens.

**Why**
- The fill alone is about 1.1:1 on the bar, so it does not solve the problem. The `border-strong` line is about 2:1 and tells the person where the accent line goes on click, the same language as the line that slides between the links.
- One rule for the links and the tabs, so the bar and the tabs under it do not react differently.

**Rejected**
- `accent-wash` as the hover fill: it means "selected".
- `border-default` as a fill: a hairline, not a surface.
- A darker `surface-hover` for the whole app: the token is used by rows, menus and buttons, so it is a separate decision.
- A rounded pill inside the bar: it does not touch the bar's line, so it reads differently from the tabs.

## Contrast (computed from `packages/catalog/tokens/export/color.{light,dark}.json`, WCAG relative luminance)

| Pair | Light | Dark |
| --- | --- | --- |
| `border-strong` (#beb0a2 / #4A4B50) on `surface-default` (#faf6ef / #1E1F22), the top bar | 1.96:1 | 1.89:1 |
| `border-strong` on `surface-canvas` (#f5eee7 / #141517), the page tab bar | 1.84:1 | 2.10:1 |
| `surface-hover` (#f0e7dc / #2D2E32) on `surface-default` | 1.14:1 | 1.22:1 |
| `surface-hover` on `surface-canvas` | 1.06:1 | 1.35:1 |
| `border-strong` on `surface-hover` (the line over the fill) | 1.73:1 | 1.56:1 |
| `accent-fill` (#d4401a / #FF6A3D) on `border-strong` (the accent line over the hover line) | 2.18:1 | 3.06:1 |

The issue's "about 2:1" is 1.84 to 2.10 depending on the surface. The line over the fill is 1.56 to 1.73:1, lower than on the bare bar, but its edge against the unfilled neighbours and the bar's line stays at the figures above; the decision is the designer's and is kept.

## Implementation notes

- The line is a `::after` on `.pl-nav-item` and on `.pl-tabs__tab`: `position: absolute; left: 0; right: 0; height: var(--border-width-emphasis)`, `background-color: transparent` at rest and `var(--color-border-strong)` on hover, with `transition: background-color var(--motion-duration-hover) var(--motion-ease-standard)`. Nothing moves or resizes, so reduced motion needs no rule.
- `NavItem`: `bottom: 0` (the links already reach over the bar's border). Tab: `bottom: -1px` like `.pl-tabs__indicator`, so the line covers the row's 1 px line; below 640 px the indicator is `bottom: 0` inside the scroll box and so is the hover line.
- Layering: the accent line is later or higher (`.pl-nav-item__line` and `.pl-appnav__line` get `z-index: 1`; `.pl-tabs__indicator` already has 2), so it covers the hover line.
- `.pl-nav-item` loses `border-radius: var(--radius-control)` (no radius on hover); the focus ring is an inset box-shadow and stays.
- `.pl-tabs__tab:hover` keeps its fill on the tab's own box. Only the first page tab gets an outset of its hover layer (#1205, below): `.pl-tabs--page .pl-tabs__tab:first-of-type` gets a `::before` (`position: absolute; inset: 0 0 0 calc(-1 * var(--space-3)); background-color: transparent; z-index: -1` under the label, `surface-hover` on hover) and its hover-line `::after` gets `left: calc(-1 * var(--space-3))` and is shown only when the tab is not `aria-selected`. The tab's own `background-color` hover is not used on that tab. No negative margin, the tab's box does not change; the list and the bar must not clip it (≥ 640 px they do not, `overflow` is visible). Below 640 px the list is `overflow-x: auto`, which would clip the outset: there the `::before` and `::after` use `left: 0`.
- The hover line is for unselected tabs only: `.pl-tabs__tab[aria-selected="true"]::after` stays transparent on hover.
- `Tabs` is one component: the rule applies to the 48 px page tab bar and to the 40 px inspector tabs alike.

## First page tab hover (#1205, designer, 21 Dec)

**Context**
5 Dec (#855): borderless rows and tabs keep text on the 40 px line, their fill, indicator and divider stick out 12 px. 16 Dec (#1081, point 1): the first tab has no left padding, text and indicator start on the inset line; nothing is pulled left. #1205 asked for the 5 Dec version; the real problem is that the hover fill of the first tab touches the "A".

**Decision**
Option D. Only the transient hover of the first tab sticks out: its fill and the 2 px hover line start 12 px to the left of the text line. The text, the line under the tabs and the selected indicator stay on the 40 px line. Do it together with #1206. The selected first tab keeps the accent line from the 40 px line, and the hover line is only for tabs that are not selected.

**Why**
The fill needs room before the first letter, and a hover is a temporary state, so it does not change the page geometry the 16 Dec rule protects.

**Rejected**
A (it moves the indicator and the line, against 16 Dec); C (text at 52, off the text line); leaving it as is (the fill touches the letter).

Link: https://github.com/sotream/paneloom/issues/1205

Our reading (defaults): 12 px is `space-3` at every width from 640 px; the hover line and the fill go to the page tab bar only (inspector tabs have their own padding).

## Open questions

- **Below 640 px, first page tab hover.** Where: Monitoring or Settings in a phone-width window, the scrolling tab bar. Why it is a question: the bar scrolls sideways and a scroll box clips whatever sticks out of it, so the 12 px outset would be cut off at the bar's left edge. Options: (1) no outset, the fill and line start on the inset line as the other tabs do (visible effect: on a phone the first tab's fill touches the first letter, as today); (2) pad the bar by 12 px on the left so the outset fits, which moves the text 12 px right of the page line below 640 px. Default: (1). Touch screens have no hover, so this matters only for a narrow desktop window.
- **Selected first tab, hovered.** Where: the selected first tab on Monitoring or Settings. Why: the decision says the hover line is for unselected tabs, and does not say about the fill. Options: (1) the fill sticks out 12 px like on the unselected first tab, the indicator stays on the 40 px line (the fill has room before the letter, a fill wider than the indicator is visible); (2) the fill stays on the tab's own box (the fill touches the letter again, but nothing is wider than the indicator). Default: (1).

- Inspector tabs share `.pl-tabs__tab`; the issue speaks of page tabs. This change applies the rule to both (one rule, as in "Why"). Say if the inspector should keep the old hover.
- A focused tab has rounded corners (`radius-control`); a hovered and focused tab shows the square 2 px line under the rounded corners. Kept as is (the ring is unchanged).

## Note at archive (21 Dec 2026)

Below 640 px the page tab list is a scroll box (`overflow-y: hidden`). A line at `bottom: -1px` would be clipped there to 1 px; on main the selected indicator already was, because its `bottom: 0` rule for narrow widths came before the base rule and never applied. The build draws the selected indicator and the hover line fully inside the box below 640 px: 2 px tall, their bottom edge on the top edge of the row's 1 px line. From 640 px up they cover the row's line as specified. Accepted by the orchestrator to avoid a clipped line; the tester checks it (3.9 at 400 px).
