## Why

Issue #523 began as "the empty canvas". The designer's decision of 4 Dec makes it a start screen without the side chat (Figma frame "Empty canvas — screens (#523)", 747:27074; components IdeaCard 747:27090 and SourceChoiceCard 751:28120). A new dashboard is built on one source, so the first run starts from the source and shows only what can be done now. Today a new dashboard opens with the Ask AI panel, a "Choose a source" state, two illustrations on one screen, canvas lines marked "copy pending #523", and suggestions that repeat themselves and show raw table names.

## What Changes

- Three layouts of an empty dashboard: the start screen (no widget, no conversation, can send; no panel, no meta line), "Start from an idea" (no widget, a conversation; panel plus idea cards on the canvas), and "This dashboard is empty." for anyone who cannot send (a viewer of a dashboard with no conversation sees only the canvas: no panel, no toggle).
- Data step with no source: `SourceChoiceCard`s for an admin open the Sources dialogs over the screen; others get the admin line.
- Describe step: heading, line, field with the source trigger inside it, up to four `IdeaCard`s 2 × 2; no caption and no "Start with" label.
- Source chosen up front: Create-dashboard source, else the only one, else the most recently used (new `localStorage` key `paneloom.newDashboard.source`), else the most recently added. "Choose a source" goes.
- On send: instant switch to the panel layout with the first bubble and "Working on your request"; the canvas stays empty (no skeletons) and the meta line reads "<source> · building the first widgets"; the field clears; a failed store returns the text.
- Header: pencil 8 px after the title, a click on the title edits; draft title "Untitled dashboard" in `text-subtle`.
- No "Source: …" under the composer; no illustration in the panel; "copy pending #523" removed.
- Suggestions (`model/src/suggestions.ts`, deterministic code, no model call): one per type, typed, readable names, no duplicates; no "Latest <rows>" without a date column ("Top 10 <rows> by <measure>" with a measure, else no table idea). **BREAKING** API shape: `{ suggestions: [{ text, type }] }`.
- Picker action "Connect database…" replaces "Connect Postgres…" (#759); the Sources "Add source" menu is unchanged.
- Design system: `IdeaCard`, `SourceChoiceCard`, `HashIcon`, `ChartBarIcon`, `MessageBox` `leading` slot, ghost select trigger.

No model prompt text changes; no billed run.

## Capabilities

### New Capabilities

- `dashboard-start-screen`

### Modified Capabilities

- `chat-panel`, `app-navigation`, `illustrations`, `form-components`

## Impact

`packages/model`, `packages/backend` (suggestions route, openapi), `packages/frontend` (Dashboard, panel, source picker, header, messages), `packages/design-system` (new components, MessageBox, SearchableSelect, PageHeader, icons), `docs/ui.md`, `docs/api.md`, `CHANGELOG.md`.
