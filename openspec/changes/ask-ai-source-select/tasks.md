Spec first. The code follows after this change is approved, one commit per task, with no AI attribution. Group 1b waits for the owner's decision on the open item of the proposal (`tableCount`); groups 2 and 3 do not wait for it.

## 1. Spec

- [ ] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 1b. Backend (only after the owner approves `tableCount`)

- [ ] 1b.1 Migration (next free number): nullable `sources.table_count integer CHECK (table_count >= 0)`, additive; the fixture of the store before it, its README paragraph and the upgrade test by the newest-1 rule of `internal-store`
- [ ] 1b.2 Write the count (tables, views and materialized views the role can read, as `POST /sources/test` counts them) at the connect check of `postgres` and `mysql` sources and after every later successful introspection of the source in the service; `api/store.ts` `sourceView`: `tableCount` for a `postgres` or `mysql` source while not null. Tests: a new source has its count; a later introspection updates it; a CSV view has no `tableCount`; a body with `tableCount` is `400`
- [ ] 1b.3 `api/openapi.ts` summaries, `docs/api.md`; the OpenAPI-routes test passes

## 2. Design system

- [ ] 2.1 `ComboboxOption` and `SelectOption`: `description` and `title`, the two-line row, breaks after `_`, `-`, `.`, the middle cut (a pure function with a fit test, unit-tested with a stub measure) per "Options with a description line"
- [ ] 2.2 `SearchableSelect` / `SelectMenu`: `actions` (the divider, the group, the keys, kept during a search and with no match), `placeholder`, `truncate="middle"` per "Actions under the list of a SelectMenu" and "A trigger cut in the middle, and a placeholder"; the modified no-match state
- [ ] 2.3 Stories in light and dark from the Figma screens (open, search, no match, no actions for a non-admin, long names, placeholder); axe and layout checks; the Time zone and currency stories unchanged

## 3. Frontend

- [ ] 3.1 `chat/panel.tsx`: the picker as a searchable `SelectInput` "Data source" ("Search sources", "Choose a source", the meta line, the terms of the type, "No sources match “<query>”."); the zero-source branch unchanged
- [ ] 3.2 The actions for an admin ("Upload CSV…" `file-text`, "Connect Postgres…" `database`) opening `AddSourceDialog` of `screens/Sources.tsx`; success adds and chooses the source (draft: `onAdded`; empty stored dashboard: as if chosen from the list); cancel returns focus to the trigger
- [ ] 3.3 `screens/Dashboard.tsx`: natural order (`Intl.Collator`, `numeric: true`, `sensitivity: "base"`, ties by id); remove `LAST_SOURCE_KEY` and its reads and writes from `chat/model.ts` and `Dashboard.tsx`
- [ ] 3.4 `messages.ts`: the texts of this change; `docs/ui.md` (the picker), `CHANGELOG.md`

## 4. Checks

- [ ] 4.1 Unit and component tests for each scenario of the two deltas; the tester's browser suites with `A11Y_BROWSER` for the panel and the select
