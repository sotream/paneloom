## Why

Hover on the top menu links and on the page tabs is barely visible (designer, #1206). `NavItem` changes only its text colour on hover, and the page tab's `surface-hover` fill is 1.06:1 on `surface-canvas` in the light theme (1.35:1 in the dark theme), too faint to see. The change gives both one hover: the fill plus a 2 px `border-strong` line on the bottom edge, in the place where the accent line goes on click.

## What Changes

- `app-navigation` (`MODIFIED`, "Top bar"): a hovered `NavItem` takes a `surface-hover` fill over its full height, no radius, and a 2 px `border-strong` line on its bottom edge. The current link's accent line covers the hover line.
- `widget-inspector` (`MODIFIED`, "Tabs"): the same for a tab of `Tabs`; the old "fill stops above the row's line" sentence and its "Hover" scenario are replaced.
- `theme-tokens` (`MODIFIED`, "surface-hover is the hover and focus fill"): the list of selectors gets `.pl-nav-item:hover` and notes the line on `.pl-tabs__tab:hover`.

Unchanged: the text colour change, the focus ring, `aria-current`, the moving accent line, the tokens (none added). The line uses the colour transition of the hover and moves nothing, so reduced motion changes nothing.

Contrast of `border-strong` on the bar surface: 1.96:1 (light) and 1.89:1 (dark) on `surface-default`; 1.84:1 and 2.10:1 on `surface-canvas`. The fill alone: 1.14:1 / 1.22:1 on `surface-default`, 1.06:1 / 1.35:1 on `surface-canvas`.

Parallel work: #1205 (the first page tab keeps its 12 px padding, the tab list gets a -12 px margin, so the fill stands 12 px left of the text). This change holds with that geometry and does not depend on it merging first.

Code (design system only): `app-nav.css`, `inspector.css`, Storybook. Spec first, then the code in its own commit. No AI attribution. Run `pnpm -r typecheck`.
