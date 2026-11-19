The owner's lead approves this change and its pull request. One commit for the change and the code, with no AI attribution and no real credential. Tester files are not edited (see 3).

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks and deltas (`chat-panel`, `source-screens`, `app-navigation`). No OpenSpec CLI is installed: the deltas were checked by hand (`## MODIFIED Requirements`, the exact requirement names, the whole requirement carried, every scenario with `#### Scenario:` and WHEN/THEN).

## 2. Code

- [x] 2.1 `chat/panel.tsx:289`: "You can view this conversation but can’t send messages."; `test/chat.test.tsx:644` compares the exact string.
- [x] 2.2 `screens/Sources.tsx:203` and `screens/Dashboards.tsx:150`: "Upload a CSV or connect a database. …"; `test/sources.test.tsx:22`, `test/dashboards.test.tsx:192`, `stories/EmptyState.stories.tsx:26`.
- [x] 2.3 `docs/ui.md:42,61,80` and `CHANGELOG.md`.
- [x] 2.4 Through `heavy.sh`: `pnpm check`, `pnpm build`, the Storybook a11y and layout suites (one at a time) and the tester browser suites with `A11Y_BROWSER`.

## 3. Tester lines that pin the old texts (for the tester; not edited here)

- [ ] 3.1 `packages/backend/test/tester-chat-nav-ui.integration.test.ts:294`: "Your role can read this conversation but not write to it." becomes "You can view this conversation but can’t send messages."
- [ ] 3.2 `packages/backend/test/tester-app-shell-pages.integration.test.ts:447`: "Upload a CSV or connect PostgreSQL. Paneloom only reads it: nothing is changed in your database." becomes "Upload a CSV or connect a database. Paneloom only reads it: nothing is changed in your database."
