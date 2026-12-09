## 1. This change

- [ ] 1.1 Proposal, design, delta specs (spec only; owner approval before any code)

## 2. Implementation

Every brief: `pnpm -r typecheck`; a clean build (`pnpm -r build`) before any browser run; Node 26 PATH; look for orphaned `cli.js serve` processes after the run; no write path to a source; no prompt text change.

- [ ] 2.1 Design system `WidgetShell`: the `error` footer action is a `ghost` Button of size `s` with an icon (`sparkles` for `errorAction` "Ask AI to fix", `rotate-cw` for Retry); `slow` and `empty` actions stay `secondary`; the reason clamps at two lines with "…" and a tooltip with the whole reason (hover and focus); stories for both
- [ ] 2.2 Frontend `canvas/error-codes.ts`, `canvas/index.tsx`: the changed-column text "“<column>” is now <received>, not <allowed>." for every source; "Ask AI to fix" replaces "Edit widget" for a missing or changed column and `query_too_expensive` (editors only); the error code line is not shown when the widget has `h` of 2 or less
- [ ] 2.3 Frontend chat panel and canvas: the button selects the widget, opens the panel (sheet under 1024 px), puts the request of its error type in the field without sending, keeps existing text, focuses the field; the inspector stays closed
- [ ] 2.4 `docs/ui.md`, `CHANGELOG.md`; `pnpm check`

## 3. Verification and tests

- [ ] 3.1 `pnpm -r typecheck`, lint, unit tests, Storybook build
- [ ] 3.2 Tester agent, black-box suite from the specs only: the three requests, collapsed panel, field with text, viewer sees no button, Retry is ghost `s` with `rotate-cw`, "Cancel query" and empty buttons unchanged, no code line at `h` 2 and a code line at `h` 4; run ALL backend `tester-*.integration.test.ts` and the frontend suites with `A11Y_BROWSER` set; look for orphaned `cli.js serve` processes

## 4. After merge

- [ ] 4.1 Remove the worktree and the branch after merge
