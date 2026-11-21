## Why

The designer decided on 8 Nov 2026 how `Tabs` looks (Figma `Tab`, node 241:1469). The component does not match it:

- `.pl-tabs__list` has `gap: var(--space-4)`, so the tabs are 16 px apart and a hover or selected state cannot fill a tab edge to edge.
- The selected indicator is the tab's own `border-bottom-color` (2 px, `margin-bottom: -1px`). It is not a part of the row's line, and it is only as wide as the tab's label because the tab has `padding: 0`.
- There is no hover fill; hover only changes the text colour.

Read on `main` (5b2fddd): `packages/design-system/src/Tabs.tsx` and the `.pl-tabs*` block at the top of `packages/design-system/src/styles/inspector.css`. No other stylesheet and nothing in `packages/frontend` overrides `.pl-tabs*` (the frontend uses `Tabs` in the inspector and in Settings, and passes no class). `motion.css` lists `.pl-tabs__tab` in its fast-transition group.

## What Changes

- Tab: padding `space-3` on all four sides, height 40 px (unchanged measure; `space-3` + 16 px line + `space-3` = 40).
- Row: no gap between tabs; one `border-default` line, 1 px, along the whole row (it already is the list's `border-bottom`; it stays).
- Selected tab: a 2 px `accent-fill` indicator across the tab's full width, drawn on top of the row's 1 px line, not instead of it. Its bottom edge is the bottom edge of the line; the bar is 1 px taller than the line and reaches 1 px up into the tab. The line stays visible under a hovered tab. The tab is 40 px and the line is below it, so the row is 41 px (it was 40: the old tab overlapped the line by 1 px).
- Hover: `surface-sunken` fill on the tab. A selected tab keeps its indicator on hover.
- Corners and labels follow the Figma `Tab` component (node 241:1469): default, hover and selected have square corners (radius 0); only the focus state rounds all four corners with `radius-control` and draws `focus-ring-surface`. Label style `control`; the label is `text-muted` when unselected and `text-default` when selected or hovered.
- Tokens only; no literal colour, no `opacity` outside keyframes (the drift tests). Roles, roving tabindex, keys, activation and ids do not change; the focus ring keeps its geometry (`--pl-ring`, equal to `focus-ring-surface`); `Tabs.tsx` is not touched.

## Capabilities

### Modified Capabilities

- `widget-inspector`: the `Tabs` requirement gets the visual rules. Its keyboard and ARIA text and scenarios stay word for word.

## Impact

`packages/design-system/src/styles/inspector.css` (the `.pl-tabs*` block only; no other block of the file), `packages/design-system/src/styles/motion.css` (the one selector for the indicator's transition), a new `packages/design-system/test/tabs-css.test.ts`, the `Tabs` story if it needs a third tab to show the row (`packages/storybook`), `CHANGELOG.md`. `Tabs.tsx`, `packages/frontend` and the other blocks of `inspector.css` are not touched.
