## Why

The Ask AI composer picks the source of a draft with a native `select` that shows names only, cut at the end. Data files often have the same name and differ only at the end (a year, a date, a quarter, a version), so the end is the part the person needs. An admin who looks for a source that is not there must also leave the draft to add it. In issue #759 the designer drew the source select (Figma PTD-Components, "Ask AI · source select — screens", variant 7 "name wraps (max 2 lines) + meta"). It also answers question 1 of #745: the menu with the add actions is this select, and its actions are "Upload CSV…" and "Connect Postgres…".

## What Changes

- The source picker of a draft becomes the searchable select of the time zone and the currency (`SearchableSelect` and its `SelectMenu`), with the search field "Search sources". The menu opens upward when there is no room below; the select sits at the bottom of the panel.
- A source row has two lines of text: the name in `body` / `text-default`, wrapping to at most two lines and breaking after `_`, `-`, `.` and a space; under it the meta in `caption` / `text-subtle` ("CSV · 30,534 rows", "PostgreSQL · 12 tables"). The check is at the right. A name longer than two lines is cut in the middle, so its end (the version, the extension) stays; the row's `title` holds the whole name.
- The closed trigger is one line and is also cut in the middle. With sources but none chosen it reads "Choose a source".
- Sources are sorted by name in natural order ("v2" before "v10"), with no sections. The remembered last used source no longer orders the list.
- The search matches the name and the type ("csv", "postgres"), case-insensitively; the first match is highlighted. No match shows `MenuMessage` "No sources match “<query>”."
- For an admin only, an action block under a `MenuDivider` at the bottom of the menu: "Upload CSV…" (`file-text`) and "Connect Postgres…" (`database`). It stays while searching and when nothing matches. An action closes the menu and opens the same dialog as on Sources; on success the new source is chosen; Cancel returns focus to the trigger and keeps the value.
- Design system: a row of the `SelectMenu` (Figma MenuItem) gets an optional second line (`description`) and a name that wraps to two lines. Time zone and currency keep their one-line rows with `trailing` at the right. The `SelectMenu` gets the optional action block and the trigger an optional middle cut and a placeholder.
- Unchanged: with no source an admin still gets the "Add source" button with the menu of Sources and anyone else the line "Ask an admin to connect a database or upload a CSV file."; a menu that holds only the actions is never shown. The "Add source" menu of Sources (CSV file, PostgreSQL, MySQL or MariaDB) does not change.

## Open item for the owner: the table count of a database source

The meta numbers come from the source view of `GET /api/v1/sources`:

- A CSV source already carries `dataset.rowCount`, so "CSV · 30,534 rows" needs no API change.
- A database source (`postgres`, `mysql`) carries no table count. The service counts tables only when it introspects (the connect check, `POST /sources/test` answers `tables`, the schema route, a chat turn) and stores nothing.

Proposed minimal, read-only addition, to be approved by the owner: a nullable `sources.table_count` column (one additive migration of the internal store, with the fixture of the store before it), written by the connect check and by every later successful introspection of the source in the service, and returned as `tableCount` on the view of a `postgres` or `mysql` source while it is not null. No route is added, no body accepts it, and nothing is written to a user data source. The count is "tables, views and materialized views the role can read", as `POST /sources/test` counts them, so it can lag behind the database until the next introspection.

Until this is approved, the row of a database source shows the engine only ("PostgreSQL", "MySQL" or "MariaDB"), and the `chat-panel` requirement says so; the count joins the meta when `tableCount` is present. The backend group of `tasks.md` waits for the approval.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `chat-panel`: modified "The source of a draft" (natural order replaces the remembered source; the actions of an admin also with sources; the look is now defined); added "The source picker in Ask AI" (rows, trigger, search, actions, the dialogs).
- `form-components`: modified "Searchable select props" and "The SelectMenu search and list" (the action block, its keys, the no-match state with actions); added "Options with a description line", "Actions under the list of a SelectMenu" and "A trigger cut in the middle, and a placeholder".

## Not in this change

- Illustration 8 (Ask AI, 240×160) belongs to `empty-state-illustrations` (PR #753), not here.
- The labels of the empty Sources page ("Connect database" and "Upload CSV file" today, "Connect Postgres" and "Upload CSV" in #753) are renamed by `empty-state-illustrations`. The app has no "Connect database…" menu item today; the label the designer asks to rename lived only in the earlier drawing, and this change uses "Connect Postgres…" from the start.
- The Figma `SelectMenu` component gets the action variant after the build (the designer, #759).

## Impact

- `packages/design-system`: `SearchableSelect.tsx`, `Combobox.tsx` (`ComboboxOption`), their CSS and stories (light and dark: open, search, no match, no actions, long names) and tests.
- `packages/frontend`: `chat/panel.tsx` (the picker), `screens/Dashboard.tsx` (natural order; no remembered source), `chat/model.ts` (`LAST_SOURCE_KEY` removed), `screens/Sources.tsx` (`AddSourceDialog` reused), `messages.ts` (the texts).
- `packages/backend`, only after the owner approves the open item: one migration, `api/store.ts` (`tableCount`), the introspection call sites, `api/openapi.ts`, `docs/api.md`.
- `docs/ui.md`, `CHANGELOG.md`.
