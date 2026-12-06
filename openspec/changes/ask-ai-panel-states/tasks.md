Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt text change and no billed run. This is part 1 of 3 of #867; the three can be built in any order.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Implementation

- [ ] 2.1 Design system, tokens: `--color-surface-action-soft` and `--color-surface-action-soft-hover` in `packages/design-system/src/styles/pending-tokens.css` (light in `:root`, dark in both dark blocks, interim comment); a guard test next to `surface-hover.test.ts` that fails and names the file when the export has them; the drift tests accept them. Never edit the export files. `pnpm -r typecheck`.
- [ ] 2.2 Design system, icon: `SquareIcon` (Lucide `square`, action, `pl-gesture--square`, shrink to 0.8 and return, reduced-motion rule) in `icons.tsx`, `ICON_CATALOGUE`, `icon-motion.css`. `pnpm -r typecheck`.
- [ ] 2.3 Design system, `MessageBox`: three looks of the send button (empty: no plate, arrow `border-strong`; sendable: `surface-action-soft`, arrow `icon-default`, hover and focus `surface-action-soft-hover` with the 2 px lift; running: Stop with `SquareIcon` 8 × 8 radius 1.5, tooltip and `aria-label` "Stop"); new props `running` and `onStop`; Enter ignored while running; `sendDisabledReason` loses the busy-turn text ("Waiting for the answer" stays for a loading conversation); stories and `docs/design-system.md`. `pnpm -r typecheck`.
- [ ] 2.4 Design system, working and ended states: a `ChatWorking` line (8 px pulsing `accent-fill` dot, "Working on your request", the counter from 5 s in `text-subtle` as "· 12 s" / "· 1 min 5 s", `aria-hidden`, the local-model line from 10 s in `caption` `text-subtle`, reduced-motion as the step dot); a `ChatEnded` block for Stopped and failures (`CircleAlertIcon` in `status-error` plus `body` / `text-default` text, or the Stopped text in `body` / `text-muted` with no icon; the Retry `IconButton` with `RotateCcwIcon`, tooltip "Retry"; a slot for the "Send again" Button and for a link); stories. `pnpm -r typecheck`.
- [ ] 2.5 Frontend, `chat/panel.tsx`, `api.ts`: an `AbortController` per turn passed to `sendChat`; the stopped turn state; the request back into the field (cursor at the end, only if the field is empty or untouched); one function from failure code to message, Retry and link; `version_changed` reloads the dashboard, puts the request back and offers "Send again" that sends (no reload-and-send); the Undo disabled with "Wait for the answer" while a turn runs; the local-model line from `model.provider`; a first request whose store failed comes back. `pnpm -r typecheck`.
- [ ] 2.6 `CHANGELOG.md`; `pnpm check`; look for orphaned `cli.js serve` processes after the run.

## 3. Tests (tester agent, from the specs only)

- [ ] 3.1 Send button: the three looks and the tokens in light and dark (computed colours), the 2 px lift on hover and focus, `aria-disabled` and "Type a request" when empty, "Send" when it can; the Stop button looks, tooltip, `aria-label` and the 0.8 shrink; Enter does nothing while it works (with and without text); Shift+Enter adds a line.
- [ ] 3.2 Working line: the dot and words at once, no counter before 5 s, "· 12 s" at 12 s, "· 1 min 5 s" at 65 s (fake the clock), the local-model line only for `ollama` and not before 10 s, the counter hidden from the log; Undo disabled with "Wait for the answer".
- [ ] 3.3 Stop, Retry and the field: Stop aborts the request (the mock sees the abort) and shows "Stopped. Nothing changed." with a Retry icon button; the request is back in the field with the cursor at the end, and not over text typed meanwhile; a failed first store brings the text back and stores no dashboard; the first request clears the field on send.
- [ ] 3.4 Failures: a red icon only, text in `text-default`; Retry for an invalid answer, `provider_unreachable`, `provider_timeout`; none for `answer_cut_off`, `widget_not_found`, `remote_not_allowed`; the Settings link for an admin only.
- [ ] 3.5 `version_changed`: the canvas shows the new version before anything is sent; the text and the "Send again" Button (size s, secondary); nothing is posted until it is pressed; then one post on the new base version.
- [ ] 3.6 Run the browser suites with A11Y_BROWSER set; `pnpm -r typecheck`; look for orphaned `cli.js serve` processes.
