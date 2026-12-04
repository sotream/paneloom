## Context

The designer's last comment on #523 (4 Dec) is the decision. Figma frame "Empty canvas — screens (#523)" (747:27074) and the components IdeaCard (747:27090) and SourceChoiceCard (751:28120) were not readable from this session (no file key in the repository), so exact sizes are left to the frame and the values below are inferred from existing tokens.

Today: `screens/Dashboard.tsx` renders the Ask AI panel for every editor on a draft and on a stored dashboard, and a canvas line marked "copy pending #523". `chat/panel.tsx` shows the empty intro (`paneloom-08`, heading, line, "This dashboard is saved with your first request."), the source picker (`chat/source-picker.tsx`) or `AddSource`, a source chip, and the suggestions as buttons. `model/src/suggestions.ts` is a deterministic generator (no model call) behind `GET /sources/{id}/suggestions`. Upload and Connect are dialogs (`AddSourceDialog` of `screens/Sources.tsx`), not pages.

## Decisions

1. **Layout is a function of three facts**: widgets, a conversation (stored messages or a turn in flight), and whether the person can send. The page decides only after the dashboard and its chat are loaded, so a stored dashboard never flashes the wrong layout.
2. **Upload and Connect are dialogs.** The start screen opens `AddSourceDialog` over itself; "Connect a database" opens the Connect dialog with PostgreSQL chosen, whose Type control already offers MySQL or MariaDB. On success the screen becomes the describe step with no navigation.
3. **The recently used source is stored in `localStorage`** (`paneloom.newDashboard.source`, the id only), written when a draft's first request stores a dashboard. This reintroduces a memory removed by `ask-ai-source-select`, but only as a default: the list stays in natural order. No server storage, no migration. A stored id not in the list is ignored; blocked storage means none. Final fallback: the first source by name, so the field never lacks a source.
4. **The source changes only on the start screen.** In the panel layout the source is in the meta line only; the panel never shows a picker. A dashboard with a conversation but no widget therefore cannot change its source in the app (the API still allows it while unlocked).
5. **Suggestions from one main table**, one per type in the order KPI, line, bar, table, each with its catalog `type`. Readable names via `humanField` / `inSentence` of `@paneloom/catalog` (already a dependency of `@paneloom/model`). The rows word is the last word of the table's readable name, or "rows" for generic words. A table with no measure gets "Number of <rows>" ideas. This is code, not prompt text: no prompt change and no billed run.
6. **"Working on your request"** is the running step of every turn, replacing "Reading your request".
7. **Title click edits** wherever the pencil is present, also on stored dashboards; the pencil stays the keyboard and touch path.
8. **New still icons** `HashIcon` (Lucide `hash`) and `ChartBarIcon` (Lucide `chart-bar`), kind `status`; the existing `ChartLineIcon` and `Table2Icon` are reused.
9. **`MessageBox` loses `noSource` and `source`**: with a source always chosen they are unreachable, and removing them removes the "copy pending #523" text. It gains an optional `leading` slot for the trigger.
10. **Ghost trigger on the searchable select** rather than a separate button and popup, so the menu, search, actions and keys stay one component.
11. **The switch on send is instant** (also the reduced-motion behaviour); focus moves to the panel's message box.

## Open questions for the designer

1. The width of `paneloom-07` on the start screen ("smaller") and the padding, gaps and heights of `IdeaCard` and `SourceChoiceCard` (not measured here).
2. The picker action label: #759 gave "Connect Postgres…" and the spec forbids "Connect database…", but the 4 Dec comment says "Connect database…".
3. Should "Latest <rows>" be offered for a table with no date or timestamp column?
4. `chart-bar` (horizontal) or `chart-column` (vertical) for the bar idea?
5. What the canvas shows while the first request runs: nothing, or a skeleton?
6. Should a viewer still see an empty Ask AI panel on a dashboard with no conversation?
7. With several sources and no remembered one, is "the first by name" the right default?

## Risks

- The suggestions API shape changes; the app is its only client and ships in the same pull request.
- The rows word is a heuristic and can read oddly for some table names; the fallback is "rows".
