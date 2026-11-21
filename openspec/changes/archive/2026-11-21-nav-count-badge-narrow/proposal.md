## Why

The merged `nav-count-badge` adds a `CountBadge` (16 px plus `space-2`, 24 px) to the Alerts item of the top bar. At a 640 px window the full bar is 661 px and the page scrolls sideways. The Menu breakpoint (below 640 px) is unchanged, so the bar needs to be narrower between 640 and 719 px, and the collapsed Menu button must not hide the attention count.

Decided in #517 (Designer, 21 Nov 2026).

## What Changes

- At 640 to 719 px the New dashboard button is icon-only (`plus`): its name "New dashboard" is its `aria-label` and a Tooltip. From 720 px it keeps its text.
- Below 640 px the bar still collapses into the Menu button. When the attention count is above 0 the Menu button shows a dot (no number) and its name is "Menu, <countLabel>". With count 0, or without a job role, it is plain "Menu" with no dot. The Alerts item in the open menu keeps its `CountBadge`.
- The 640 px breakpoint does not change.

## Capabilities

### Modified Capabilities

- `app-navigation`: "Top bar" (the New dashboard button at 640 to 719 px); a new requirement for the Menu button's dot and name.
- `app-shell`: "Accessibility, themes and responsiveness" (the Menu button's name and dot; no horizontal scroll at 640 px with the count).

## Impact

`packages/frontend` (`topbar.tsx`, `ui` styles), `packages/design-system` (a dot style for the Menu button, as `.pl-chat__unread`), `docs/ui.md`, `CHANGELOG.md`, tests. No API change.

The requirement "The Alerts item and tabs count what needs attention" lives in the open change `nav-count-badge` and is not modified here (the Menu name uses the same sum and `countLabel`). "Top bar" is modified from the text in the open change `app-shell` (`specs/app-navigation`), which is not yet archived and is the current source: **`app-shell` must be archived before this change**, and `nav-count-badge` before implementation so the Alerts count exists to show. "Accessibility, themes and responsiveness" is in the main `app-shell` spec and is copied from it.
