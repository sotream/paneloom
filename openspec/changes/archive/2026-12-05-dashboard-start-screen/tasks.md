Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Model and API

- [x] 2.1 `packages/model/src/suggestions.ts`: main table, one idea per type with `type`, readable names, rows word, no duplicates; "Latest <rows>" only with a time column, else "Top 10 <rows> by <measure>", else no table idea; tests for every scenario of "Suggestions come from numeric columns"
- [x] 2.2 `packages/backend/src/api/chat.ts`, `api/openapi.ts`: the `{ suggestions: [{ text, type }] }` answer; `docs/api.md`, `docs/model.md`

## 3. Design system

- [x] 3.1 `HashIcon`, `ChartBarIcon` (status) in `icons.tsx` and `ICON_CATALOGUE`
- [x] 3.2 `IdeaCard` (28 × 28 tile, one-line ellipsis) and `SourceChoiceCard` (32 × 32 tile, equal heights) with the designer's paddings and gaps, stories (light, dark) and tests
- [x] 3.3 `MessageBox`: `leading` slot; remove `source` and `noSource`
- [x] 3.4 Searchable select: `trigger="ghost"` with `leadingIcon`, stories and tests
- [x] 3.5 `PageHeader`: title takes its text width, pencil 8 px after it, menu at the far right

## 4. Frontend

- [x] 4.1 `screens/Dashboard.tsx`: the three layouts (a viewer with no conversation: canvas only, no panel, no toggle), column 720 and `paneloom-07` at 324 × 144, empty canvas and "<source> · building the first widgets" while the first request runs, the start screen (data step, describe step), idea cards, the instant switch on send, restore on a failed store; remove "copy pending #523"
- [x] 4.2 `chat/panel.tsx`: no intro, illustration, picker, suggestions or source chip; step label "Working on your request" (`chat/model.ts`)
- [x] 4.3 Source chosen up front (fallback: most recently added by `createdAt`), "Connect database…" in the picker actions, and `paneloom.newDashboard.source` (`new-dashboard.tsx`, `chat/model.ts`)
- [x] 4.4 `screens/dashboard-header.tsx`: title click edits; the draft title as text in `text-subtle`
- [x] 4.5 `messages.ts`, `api.ts`, `types.ts`; `docs/ui.md`, `CHANGELOG.md`
- [x] 4.6 `pnpm check`, tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 5. Tests (tester agent, from the specs only)

- [x] 5.1 Black-box API tests for the suggestions answer
- [x] 5.2 Browser tests for the start screen, the switch on send, the header and the source default
