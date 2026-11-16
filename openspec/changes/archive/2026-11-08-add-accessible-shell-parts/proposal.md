## Why

The frontend cannot use the design-system `WidgetShell` as it is without making the app less accessible and changing what its tests check. A trial swap (2026-11-07) found five gaps, none of them visual:

- the Show query and Edit buttons have fixed names ("Show query", "Edit"), so on a page with several widgets they cannot be told apart (the app had "Show query of <title>" and "Edit <title> with AI");
- Show query has no `aria-expanded`, and cannot be shown disabled while there is no result yet (it is only present or absent);
- the error block is not an alert;
- the widget title is a paragraph, not a heading;
- a Tooltip on an icon button repeats the same fixed name.

## What Changes

- `WidgetShell`: the title is a heading (level 2 by default, `titleLevel` 2 to 4); `showQueryLabel` and `editLabel` set the accessible name of the two header buttons; `queryOpen` sets `aria-expanded` on Show query; `queryDisabled` shows it disabled instead of hiding it; the error block has `role="alert"`.
- `ShowQuery`: takes `ariaLabel`, `expanded` and `disabled`.
- Nothing changes in how the shell looks. No new element, colour, size or state appears; the new props only set attributes and the choice between a present-but-disabled and an absent button.

## Capabilities

### Modified Capabilities

- `widget-shell`: header buttons, title element, error role.
- `controls`: `ShowQuery` accessibility props.

## Impact

- `packages/design-system/src/WidgetShell.tsx`, `ShowQuery.tsx`, tests, `docs/design-system.md`, `CHANGELOG.md`.
- No frontend change in this change; the frontend swap (task 2.3 of `swap-frontend-to-design-system`) uses it afterwards.

## Out of scope

- A cancelled state, a slot for panels below the body, a different layout: these are visual and wait for the designer. The frontend keeps showing "Cancelled." and its edit and query panels itself, outside the shell.
