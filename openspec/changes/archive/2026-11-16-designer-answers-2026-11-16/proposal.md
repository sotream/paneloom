## Why

The designer answered six open points on 2026-11-16 (source: her written answers, kept outside the repository; short quotes below). Four change code, one is a no-op and one is a check of what exists.

## What Changes

- **Pressed state** (point 1: "Button and IconButton at press shrink to 0.98, the colour does not change. In reduced motion nothing happens. Menu items and dashboard cards have no pressed state."). `Button` and `IconButton` scale to 0.98 on `:active` over `--motion-duration-fast` with `--motion-ease-standard`; no colour change; no transform under reduced motion; a disabled button does not scale.
- **Sort icon** (point 2: "We remove the sort icon in the widget header, sorting stays in the inspector. No need to reserve a place for it."). Every "a sort icon will join Show as table" sentence goes. The header order is Show as table, divider, Show query, Edit.
- **Layout thumbnail** (point 3: "`surface-sunken` is the background of the whole thumbnail, with a 1 px `border-default` outline, and the widget rectangles are filled `border-strong`. [...] I am still reviewing the thumbnails, so do not spend much time on them."). Minimal change in `layout-thumbnail.css`.
- **Copy for AI and Version history** (point 4: "what already really works behind them? If there is no implementation yet, we hide them from the menu until the end of the MVP."). Both are implemented and stay; what each does was verified end to end and is recorded in the pull request.
- **"Header"** (point 5: "'Header' is only the top bar. The row '‹ Dashboards' with the dashboard name is the content of the page"). No code change; `docs/ui.md` says so.
- **Stagger** (point 6: "the largest delay is 240 ms: delay min(i, 4) x 60, positions 0-4. Widgets after the fifth appear together with the fifth."). `MAX_STAGGER_STEP` goes from 3 to 4.

## Capabilities

### Modified Capabilities

- `controls`: the pressed state of `Button` and `IconButton`.
- `reduced-motion`: no pressed transform.
- `widget-animations`: the stagger has five positions.
- `app-navigation`: the Dashboards page thumbnail look and the widget header icon order (no sort icon).

## Impact

- `packages/design-system` (`controls.css`, `motion.css`, `layout-thumbnail.css`, `WidgetShell` comment and clamp), `packages/frontend/src/canvas/motion.ts`, tests, stories, `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`. No API, token, prompt or backend change; no paid run.

## Out of scope

- Dirty data (point 7: the designer will answer separately).
- Any pressed state for menu items or cards.
- The form components.
