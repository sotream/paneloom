## 1. Backend

- [ ] 1.1 Migration `0025_chat_cut.sql`: nullable `dashboards.chat_from_seq`; upgrade test from the previous store
- [ ] 1.2 `POST /api/v1/dashboards/{id}/source` in `api/dashboards.ts`: body checks, `edit` on the dashboard and `use` on both sources, `source_locked`, `version_conflict`, no new version, keep or clear the chat by the old source's mode, restrict on a restricted target, one audit entry; its rows in the permission table (`roles`, `editor`) and the table of needs (`resource-access`); completeness tests
- [ ] 1.3 `api/chat.ts`: read history with `seq > chat_from_seq`, and take the second-question count from it; the prompt and its ids unchanged
- [ ] 1.4 `api/openapi.ts`, `docs/api.md`

## 2. Frontend

- [ ] 2.1 Start screen: clear the field on a source change only when it holds an unedited idea (track input since the card was activated)
- [ ] 2.2 Panel: "Source: <name>" and the ghost `s` "Change source" under the latest answer with the four conditions, the shared source menu with its admin actions, disabled while the call runs, the error line
- [ ] 2.3 After a choice: drop the options, put the last request back (rule and exceptions), refresh the line, the meta line and the canvas ideas, focus the field; a request flagged as idea or option at send time
- [ ] 2.4 Restricted old source: show the start screen with the new source and the request in the field
- [ ] 2.5 `messages.ts`, `api.ts`, `types.ts`; `docs/ui.md`, `CHANGELOG.md`

## 3. Checks

- [ ] 3.1 `pnpm -r typecheck`
- [ ] 3.2 lint
- [ ] 3.3 unit tests
- [ ] 3.4 storybook (stories and its check for the panel line)
- [ ] 3.5 `pnpm check`; the tester's browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. Tests (tester agent, from the specs only)

- [ ] 4.1 Black-box API tests for the new route and for the history cut
- [ ] 4.2 Browser tests for the line and button conditions, the field rules, the stay-in-chat result and the restricted case

## 5. After merge

- [ ] 5.1 Remove the worktree and the branch after the merge
