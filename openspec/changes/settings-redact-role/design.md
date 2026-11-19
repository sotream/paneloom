## Decisions

### 1. The key is omitted, not sent empty

For an `editor` or a `viewer` the answer has no `redactColumns` key. An empty list would say "nothing is hidden", which is false and would mislead a client; an absent key says "not yours to see". It is also how `jobs` is left out for a viewer (`alerts-ui`). The role test is `rank(actor.role) >= rank("admin")`, beside the `jobs` test, in `settingsBody`; the actor is the one `alerts-ui` already threads from `GET` and `PUT /settings`, so nothing new is threaded. A `null` actor gets neither key.

### 2. Consumers checked

- **Server-side redaction** reads `getSettings(deps.pool).redactColumns` from the store (`introspect` in `access.ts`, `sources.ts` schema route, `generate.ts`, `chat.ts`, `dashboards.ts`, `execute-widget.ts`, Copy for AI in `copy.ts` through `dashboards.ts`), never the `/settings` body, so it does not change.
- **Frontend**: only `screens/Settings.tsx` reads the field (`types.ts` `SettingsView`, `api.ts` `putSettings`). The field becomes optional in `SettingsView`; the admin form reads it with `?? []`. The schema and Copy for AI paths get their hidden columns from the server.
- **OpenAPI**: the settings entries are summaries without a response schema; the summaries name the rule.
- **Tests that read the key as an admin** (`GET` then `PUT` with `cur.redactColumns`) use the admin token and keep working.

### 3. The non-admin screen

"Your settings" is removed rather than trimmed: without the hidden columns it would hold only "Sample values to the model: on/off" and "Category values to the model: on/off", which "Where your data goes" already states as "Sample values: sent/not sent" and "Category values: sent/not sent". The section was not in a living requirement, so only the ADDED requirement describes the new screen.

### 4. Version history and Sources for a viewer (no change)

- Version history: `app-navigation` "Dashboard page header", scenario "A viewer" (the menu holds Version history), and `dialog-notice` (Version history has the list, a Close button and no footer). The dialog in `dashboard-header.tsx` is read-only for every role; there is no Restore button at all.
- Sources: `roles` "The app follows the role", scenario "Viewer's screens" (no Connect, no Upload, no delete); `source-screens` scenario "A viewer" (no "Show sample values") and "A viewer" of "Create dashboard" (none).

So no scenario is added for either.

### 5. Spec form

Both deltas are ADDED requirements that extend the living ones, as `alerts-ui` did for `jobs`, so the stale living "Settings" text (which predates `categoryValues`) is not restated here. The `openspec` CLI is not installed; the structure was checked by hand (headers, `#### Scenario:` blocks, GIVEN/WHEN/THEN).
