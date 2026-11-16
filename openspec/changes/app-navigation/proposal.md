## Why

Designer round 7 (points 4, 6, 7, 9) changes how people move through the app. Today the top bar holds Build, Dashboards, Sources, Settings, Access, the person's label and a Sign out button; a dashboard is opened at `#/build/<id>`, which is also where one is made; Dashboards is a plain list; Settings and Access are separate screens; the widget header has Show query, Show as table and Edit in that order. The owner decided to build this now on the existing components. The chat panel (point 5) and the deletion dialog (point 8) are separate changes.

## What Changes

- **Top bar**: brand, links **Dashboards** and **Sources**, a **New dashboard** button (editors and admins), a **theme toggle** (light, dark; the first visit follows the system) and an **account menu** with the person's label, **Settings** and **Sign out**. The Build, Settings and Access links leave the bar.
- **Routes**: `#/dashboards` (the page of cards), `#/dashboards/new` (what Build is now; the chat change replaces its body), `#/dashboards/<id>` (a dashboard), `#/settings/<tab>` with tabs `general`, `data-privacy`, `access-tokens`. The old hashes `#/build`, `#/build/<id>`, `#/access` and `#/settings` redirect (replace, no history entry) so saved links keep working.
- **Settings** is one screen with tabs **General**, **Data & privacy** and **Access tokens** (admin only; today's Access screen).
- **Dashboards page**: cards, each with a **layout thumbnail** (the widgets' rectangles at their grid positions, no data), the title, the source name and the update time. A card is a link to the dashboard.
- **Dashboard page header**: the title and source, and a **⋯ menu** with the actions of the dashboard (Copy for AI, Version history, Delete). Delete uses the existing confirmation.
- **Widget header icons**: icons that change the view first (Show as table), then a divider, then the inspector icons (Show query, Edit).
- `docs/spec.md`: one sentence (section 6, the settings screen is "Settings, Data & privacy tab").

## Capabilities

### New Capabilities

- `app-navigation`: the top bar, routes, Settings tabs, the Dashboards page, the dashboard header and the widget header icon order.

### Modified Capabilities

None.

## Impact

- `packages/frontend` (`App.tsx`, `router.ts`, screens, `ui`), `packages/design-system` (a menu, a divider in the widget header, a layout thumbnail if it does not exist), `docs/ui.md`, `docs/spec.md` (one sentence), `CHANGELOG.md`. No backend change: the list of dashboards already returns what the cards need, except the layout (see design).

## Out of scope

- The chat panel, the empty-dashboard flow and the Refine replacement (change B).
- The deletion dialog for sources (change C).
- Dirty data.
- Per-dashboard sharing, folders, search, sorting and filtering of the Dashboards page.
