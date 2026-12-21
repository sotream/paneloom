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
- `.pl-tabs__tab:hover` keeps its fill; the fill is the tab's own box as it is today (the first page tab starts on the inset line), with no extra rule and no negative margin.
- `Tabs` is one component: the rule applies to the 48 px page tab bar and to the 40 px inspector tabs alike.

## Open questions

- Inspector tabs share `.pl-tabs__tab`; the issue speaks of page tabs. This change applies the rule to both (one rule, as in "Why"). Say if the inspector should keep the old hover.
- A focused tab has rounded corners (`radius-control`); a hovered and focused tab shows the square 2 px line under the rounded corners. Kept as is (the ring is unchanged).
