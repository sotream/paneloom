## Why

The designer answered three open text questions on 19 November. Two change a line in the app today: the viewer's caption in the Ask AI panel and the admin's "Add your data" line on the empty Dashboards and Sources pages (the question left open in `designer-review-5`). The third fixes the order and texts of the access screens that `per-resource-access` 3.3-3.5 will build; it is recorded now so that those screens start from her answer, and no code changes for it here.

## What changes

1. **The viewer's caption in Ask AI.** "Your role can read this conversation but not write to it." becomes "You can view this conversation but can’t send messages." (a typographic apostrophe in "can’t"). Code: `packages/frontend/src/chat/panel.tsx:289`. No spec stated the text before; it goes into `chat-panel` "Message box" with a scenario.
2. **"Add your data", admin.** "Upload a CSV or connect PostgreSQL. Paneloom only reads it: nothing is changed in your database." becomes "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database." on the empty Sources page and on the empty Dashboards page of an admin with no source. Code: `screens/Sources.tsx:203`, `screens/Dashboards.tsx:150`. The dialog titles ("Connect PostgreSQL", "Upload CSV"), the Connect dialog's PostgreSQL default and every MySQL-specific hint are unchanged.
3. **Access screens (design only).** The dashboard ⋯ share group, the Share dialog line and the owner row: see `design.md`. No code and no delta until 3.3-3.5 are built.

## Capabilities

### Modified Capabilities

- `chat-panel`: "Message box" (living).
- `source-screens`: "The empty Sources page" (from the unarchived `designer-review-5`; this change archives after it).
- `app-navigation`: "Empty pages" (from the unarchived `designer-review-5`; this change archives after it). The text is the same; the exact line and a scenario for the admin with no source are added.

## Impact

- **Frontend:** `chat/panel.tsx`, `screens/Sources.tsx`, `screens/Dashboards.tsx` and their tests (`chat.test.tsx`, `sources.test.tsx`, `dashboards.test.tsx`).
- **Storybook:** `stories/EmptyState.stories.tsx`.
- **Docs:** `docs/ui.md`, `CHANGELOG.md`.
- **Tester files** are not edited; the two lines that pin the old texts are listed in `tasks.md`.
- **Unchanged:** API, store, design-system components and tokens.
