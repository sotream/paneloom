## Why

"Copy for AI" holds the request that made the dashboard and the instructions of AI edits, but only for the `editor` and `admin` roles; a `viewer` gets the text without them (`add-query-details-and-copy-for-ai`, #55). The owner decides that the request is not secret from people who can open the dashboard, and that a viewer needs it to ask another AI tool a good question about the widget. So the request lines go to every role. The person who writes the request should know this when they write it.

## What Changes

- **Copy for AI**: the request lines (the generation request, then the instructions of AI edits of this widget) are part of `forAi` for every role, `viewer` included. A dashboard with no stored request has none, for any role. The rest of the text is unchanged.
- **Build screen**: one fixed sentence under the request field: "Your request is kept with the dashboard and is visible to everyone who can open it."
- This supersedes the viewer rule of `add-query-details-and-copy-for-ai` (that merged change is not edited).

## Capabilities

### Modified Capabilities

- `copy-for-ai` (`add-query-details-and-copy-for-ai`, as modified by `polish-widget-inspector`): request lines for every role.

### New Capabilities

- `build-screen`: the visibility sentence under the request field.

## Impact

- `packages/backend/src/copy.ts` and `src/api/dashboards.ts` (no role check for the request lines; `includeRequests` goes away), `packages/frontend/src/screens/Build.tsx`, `packages/frontend/src/messages.ts`, tests, `docs/api.md` (the copy route row), `docs/security.md` and `docs/threat-model.md` (what a viewer can read), `docs/ui.md`, `CHANGELOG.md`.
- No migration, no contract change, no new route. The audit log is unchanged (still admin only); the request text was already stored with every version, so nothing new is stored, only shown to more roles. Dashboards created before the request was kept have none and are unchanged.

## Out of scope

- Hiding the request from anyone (the owner decided against it).
- A per-dashboard switch for the visibility.
- Showing the request anywhere else than "Copy for AI" and the Build field note.
