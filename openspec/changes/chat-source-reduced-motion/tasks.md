Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. CSS

- [ ] 1.1 `packages/frontend/src/ui/ui.css`, right after the `@keyframes chat-source-clip` line (about line 206): add

  ```css
  /* reduced motion: the line has its final box at once and only fades in (issue #1067); nothing above it moves */
  @media (prefers-reduced-motion: reduce) {
    .chat-source { animation: pl-in-fade var(--motion-duration-fast) var(--motion-ease-standard) backwards; }
    .chat-source__inner { animation: none; }
  }
  ```

  `pl-in-fade` is the design system's opacity-only keyframe (`packages/design-system/src/styles/motion.css`). Do not change the normal-motion rules above. Update the comment on line 202 ("also with reduced motion (a layout reveal, not a decoration)") to say that reduced motion fades only.
- [ ] 1.2 Do not add a mount delay or a second render for the line: it must stay in the same render as the settled answer (`setMessages` then `setTurn(undefined)` in the `send` function batch into one render). Check `packages/frontend/src/chat/panel.tsx` (`sourceChange`, the `useLayoutEffect` with the 750 ms `requestAnimationFrame` loop): the line is mounted in the same render as the settled answer, so no change is needed; the loop only pins `scrollTop` to the end and does nothing visible when the height does not change. Leave it.

## 2. Tests

- [ ] 2.1 `packages/frontend/test/review-css.test.ts` (or a new `chat-source-motion.test.ts` next to it, same `readFileSync` pattern on `src/ui/ui.css`): assert that the stylesheet has a `@media (prefers-reduced-motion: reduce)` block holding `.chat-source { animation: pl-in-fade var(--motion-duration-fast)` and `.chat-source__inner { animation: none`, and that no `chat-source-in` appears inside a reduced-motion block; assert the normal rule still names `chat-source-in` and `--motion-duration-reveal`.
- [ ] 2.2 `packages/frontend/test/change-source-in-chat.test.tsx`: the line still renders under a question and a text answer with the same text and button (jsdom has no layout, so no motion is checked here).
- [ ] 2.3 Browser check with the tester browser suites (`A11Y_BROWSER`, they skip silently otherwise; see `packages/frontend/test`, the suites that already emulate media): with `prefers-reduced-motion: reduce` emulated, open a dashboard that never had a widget, send a request that is answered with a question; sample on `requestAnimationFrame` from the first frame in which the answer bubble (not the working dots) is present, to 1 s later (a `MutationObserver` on the log that sees the bubble with the line in it starts the sampling; assert the line is already in that same mutation): `getBoundingClientRect().height` of `.chat-source` is the same value in the first sample and the last; the top of the answer bubble and `log.scrollTop` do not change; the computed `opacity` of `.chat-source` goes from below 1 to 1. Repeat with no emulation: the height grows from 0 (the old behaviour).

## 3. Checks

- [ ] 3.1 `pnpm -r typecheck`
- [ ] 3.2 `pnpm lint`
- [ ] 3.3 `pnpm --filter @paneloom/frontend test`; design-system and storybook tests are not touched (no component change), so `pnpm build-storybook` is not needed.
- [ ] 3.4 Open the app, set the OS or devtools to reduced motion, and look at a Source line appearing: no bubble drift, only a fade.
