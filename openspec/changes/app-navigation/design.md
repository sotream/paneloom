## Context

The shell lives in `packages/frontend/src/App.tsx`; routes are hashes (`router.ts`); the roles decide which links show. Dashboards, Sources, Settings, Access and Build are separate screens built from the frontend's own `ui` components, plus the design-system `IconButton`, `Tooltip` and `Tabs`.

I did not have the text of the designer's points 4, 6, 7 and 9; this follows the owner's summary. Items marked (assumed) need the designer's check.

## Decisions

1. **Hash routes stay.** No router library. New shapes are parsed in `parseHash`; old shapes map to new ones in one table, and the app replaces the hash on load.
2. **`new` is not an id.** `#/dashboards/new` is matched before `#/dashboards/<id>`; a dashboard id is never `new` (ids are UUIDs).
3. **Roles.** A viewer sees Dashboards, Sources, the theme toggle and the account menu with Settings (General, Data & privacy read-only as today). New dashboard needs `editor`. Access tokens tab needs `admin`; for others the tab is absent and `#/settings/access-tokens` shows "Not found".
4. **Theme toggle** sets `data-theme` on the root and keeps the choice in `localStorage` (per browser, a convenience, not stored on the server). With no choice the page follows `prefers-color-scheme`, as the tokens already do. It is a button with `aria-pressed` and a name that says what it does ("Switch to dark theme").
5. **Account menu** is a menu button (APG menu button pattern): Arrow keys, Home/End, Escape returns focus to the button. Its trigger shows the person's label (truncated with a Tooltip) and an icon. The menu is the design-system menu from `widget-animations`' neighbours if it exists, otherwise a small one added here.
6. **Layout thumbnail.** The cards need each widget's position and size. The list endpoint returns `layout: [{ x, y, w, h, type }]` (no titles, no queries, no data) so no card needs the full dashboard. The thumbnail is an inline SVG, `aria-hidden`, widgets as rounded rectangles tinted by type (KPI, chart, table, filter); the grid is 12 columns, the height follows the last row, capped at a fixed ratio. (assumed: tint by type; one neutral tint is the fallback.)
7. **⋯ menu on the dashboard.** Items: Copy for AI, Version history, Delete (danger tone when the design system has it, see change `source-delete-cascade`; until then the existing destructive style). Items the role may not use are absent, not disabled. Rename is not in the menu: the title is edited where it is today.
8. **Widget header order.** In `WidgetShell` actions: view-changing icons, a 1 px divider (`role="separator"`, hidden when either group is empty), then inspector icons. Today: Show query, Show as table, Edit. After: Show as table, divider, Show query, Edit. Tab order follows visual order. Tests that locate buttons by name keep working.
9. **Settings tabs** use the design-system `Tabs`; the active tab is in the hash so a reload and a shared link keep it. General holds what is not about data (assumed: the model name and provider, read-only, and the theme choice); Data & privacy holds today's fields (include samples, category values, hidden columns and where each data category is processed); Access tokens is today's Access screen unchanged.

## Risks

- The `layout` field adds a few hundred bytes per dashboard to the list. The list is capped as today.
- Old links from documents and the README to `#/build` redirect, so nothing breaks, but the docs must be updated in the same PR.
- A person with a narrow screen: the bar collapses as today (the Menu button), and the account menu is inside it.

## Open questions

1. What does General hold, beyond the theme? (assumed above)
2. Is the thumbnail tinted by widget type, or one neutral tint?
3. Is the New dashboard button primary on every page or only on Dashboards?
