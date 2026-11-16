## Why

Designer round 7 (points 4, 6, 7, 9, from her own text) changes how people move through the app. Today the top bar holds Build, Dashboards, Sources, Settings, Access, the person's label and a Sign out button; a dashboard is opened at `#/build/<id>`, which is also where one is made; Dashboards is a plain list; Settings and Access are separate screens; the widget header has Show query, Show as table and Edit in that order. The owner decided to build this now on the existing components. The chat panel (point 5) and the deletion dialog (point 8) are separate changes.

## What Changes

- **Top bar**: brand, links **Dashboards** and **Sources**; on the right the primary **New dashboard** button (editors and admins, on every page), a **theme toggle** IconButton (moon in light, sun in dark; until the person presses it the theme follows the system) and an **account menu** with the name, the role, "Signed in with an access token" (token mode), **Settings** and **Sign out** (no framed button; "static token" is no longer a name). The active section has a 2 px `accent-fill` line under it, not a pill; Settings has none. The Build, Settings and Access links leave the bar.
- **Routes**: `#/dashboards` (the page of cards), `#/dashboards/new` (what Build is now; the chat change replaces its body), `#/dashboards/<id>` (a dashboard), `#/settings/<tab>` with tabs `general`, `data-privacy`, `access-tokens`. The old hashes `#/build`, `#/build/<id>`, `#/access` and `#/settings` redirect (replace, no history entry) so saved links keep working.
- **Settings** is one screen with tabs **General** (System / Light / Dark), **Data & privacy** and **Access tokens** (admin only; today's Access screen).
- **Dashboards page**: cards, each with a **layout thumbnail** (the widgets' rectangles at their 12-column grid positions with a type icon, no data, neutral grey: the whole thumbnail `surface-sunken` with a 1 px `border-default` outline, the rectangles filled `border-strong`), the title, the source name, the widget count and the update time. Hover: `border-strong`, `shadow-popover`, lift 2 px. A card's ⋯ menu (shown on hover and focus) is a sibling of the card link, not inside it. With no sources the empty state says "Connect data first" and links to Sources.
- **Dashboard page header**: "‹ Dashboards" (back), the title, a metadata row (source, widget count, updated) and a **⋯ menu**: Rename, Duplicate, Copy link, Copy for AI, Version history, a divider, Delete dashboard (danger). **For the designer to confirm:** Copy for AI and Version history are not in her list; they stay (above the divider) because they exist today and have no other place. Delete uses the existing confirmation.
- **Rename and Duplicate** need no new endpoint (see design): Rename is a `PUT` with a new title, Duplicate is `POST /api/v1/dashboards` with the same source and content under a new title. The list endpoint gains `layout` and `widgetCount`.
- **Widget header icons**: icons that change the view in place first (Show as table), then a divider, then the inspector icons (Show query, Edit). This replaces the order of 13-14 November.
- **Page transitions** (moved here from `widget-animations`): navigation and header stay; old content exits over `--motion-duration-fast`, new content enters over `--motion-duration-base` with a 4 px rise, the underline moves over fast. A theme switch cross-fades over base (View Transitions where available).
- `docs/spec.md`: one sentence (section 6, the settings screen is "Settings, Data & privacy tab").

## Capabilities

### New Capabilities

- `app-navigation`: the top bar, routes, Settings tabs, the Dashboards page, the dashboard header and the widget header icon order.

### Modified Capabilities

None.

## Impact

- `packages/frontend` (`App.tsx`, `router.ts`, screens, `ui`), `packages/design-system` (a menu, a divider in the widget header, a layout thumbnail if it does not exist), `docs/ui.md`, `docs/spec.md` (one sentence), `CHANGELOG.md`. Backend: the list of dashboards adds `layout` and `widgetCount` (no other endpoint changes).

## Out of scope

- The chat panel, the empty-dashboard flow and the Refine replacement (change B).
- The deletion dialog for sources (change C).
- Dirty data.
- Per-dashboard sharing, folders, search, sorting and filtering of the Dashboards page.
