## Why

The Query tab's "Assumptions" lists only what the AI decided (and the generated direction line). Since `edit-tab-settings-and-pins`, a person can also set fields by hand (Title, Which change is good, Sort) and pin them, but those choices are not visible in the Query tab, and nothing says who made a choice. The designer's newest frames (Figma `W4Mo7g2KGL29K7iuzp0V5u`, nodes 299:2121 "Inspector Query · KPI polarity — light" and 299:2208, dark) turn the section into "Choices": everything the widget rests on, each row marked with its source, AI or a person.

## What Changes

- **Query tab:** "Assumptions" becomes **"Choices"** with the subtitle "What AI decided and what you set. Check these first." Rows: the AI's assumptions, the generated direction line, and one row per pinned field ("<field label>: <value>"). Every row has a **ChoiceSource** badge before "Change" ("AI", or a filled pin and "You"; for another person's choice "Set by <name>"), and "Change" for editors on every row.
- **Source of truth:** the widget's `pinned` list. A pinned field is a person's choice, an unpinned one is the AI's.
- **Names:** `dashboard_versions` records the actor of every version (migration `0008`), and a new read-only endpoint answers, for each pinned path of a widget, who pinned it.
- **Design system:** a `ChoiceSource` component (`who`, `label`).
- **Copy for AI:** the section is "Choices:" and each line says "AI" or "set by a person", without names.
- No prompt change.

## Capabilities

### Modified Capabilities

- `widget-inspector` (see `edit-tab-settings-and-pins`): the Choices section of the Query tab.
- `dashboard-versions` (see `edit-tab-settings-and-pins`): the actor of a version, the choices endpoint.
- `copy-for-ai` (see `low-confidence-reason-and-polarity-line`): the Choices section of the copied text.
- `frontend-components`: `ChoiceSource`.

## Impact

- `packages/catalog` (`reading.ts`: one `choiceRows` helper shared by the frontend and the backend), `packages/backend` (migration `0008_version_actor.sql` and an upgrade fixture generation, `api/store.ts`, `api/dashboards.ts`, `copy.ts`, `openapi.ts`, tests), `packages/design-system` (`ChoiceSource`, story, tests), `packages/frontend` (`canvas/query-tab.tsx`, `api.ts`, `messages.ts`, tests), `docs/api.md`, `docs/ui.md`, `docs/design-system.md`, `CHANGELOG.md`.
- A person's display name becomes visible to everyone who can open the dashboard (see the privacy decision and the open question).

## Out of scope

- Pinned paths the Settings section cannot set (a pin made through the API on another prop): they are kept and restored as today but get no row.
- Showing the actor in the Edit tab's History (it shows "You" and "AI" only).
- Any change to who may pin or edit.
