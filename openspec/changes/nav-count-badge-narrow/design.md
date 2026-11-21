## Context

`nav-count-badge` makes the Alerts item 24 px wider. At 640 px the bar is 661 px. The spec collapses the bar into "Menu" only below 640 px.

## Decisions (the Designer, #517, 21 Nov 2026)

1. **The Menu breakpoint stays at 640 px.** *Rejected:* raising it to 685 or 720 px (a desktop-narrow window would lose the bar for 24 px of badge; the bar at 685 px would still be a magic number tied to the badge, and 720 px moves every tablet-width window to a menu).
2. **At 640 to 719 px the New dashboard button is icon-only** (`plus`), named "New dashboard" by `aria-label` and a Tooltip. From 720 px it keeps its text. The icon-only form is the same button, same `primary` look and height.
3. **Below 640 px the Menu button carries a dot** when the attention count (the sum on the Alerts item) is above 0, so the state is visible before the menu opens. The name is "Menu, 3 need attention" or "Menu, 1 needs attention" (the same `countLabel`). With count 0 or no job role: "Menu", no dot. The Alerts item in the open menu keeps its `CountBadge`. *Rejected:* a number on the Menu button (no room, and the item shows it).

## Dot (Engineer's proposal, the Designer may change it)

Same look as the chat strip's unread dot (`.pl-chat__unread` in `packages/design-system/src/styles/chat.css`): 8 px circle, `accent-fill`, 2 px `surface-default` ring, centred on the Menu button's top-right corner, `aria-hidden`.

## Acceptance

At 640, 680 and 719 px with "99+" on Alerts the bar does not overflow (no horizontal page scroll); at 720 px New dashboard has its text.
