Spec first. The owner approves this change before any code. One commit, one pull request, squash merged.

Rules for every group:
- No AI attribution in a commit or a pull request.
- No real credential; test values only. Never read `.env` files.
- No billed model run. Stop every service you started, and check `ps` for an orphan `cli.js serve` under your worktree before you report.
- Prefix runs with `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"`.

## 1. Implementation

- [ ] 1.1 `packages/frontend/src/chat/panel.tsx` (about line 460): in the working row of a turn, when `showSourceNow` is true, render an empty `<div className="chat-source-reserve" aria-hidden="true" />`. Do not change `showSource` or when the line mounts.
- [ ] 1.2 `packages/frontend/src/ui/ui.css`: `.chat-source-reserve { display: none; }`, and inside the existing reduced-motion block `.chat-source-reserve { display: block; height: <height of the Source line, 42 px with the -6 px gap>; }`. Take the value from the line's own tokens; no new number if one exists. Normal motion rules stay.
- [ ] 1.3 Unit test in `packages/frontend/test` (next to `change-source-in-chat.test.tsx`): the working row has the box with `aria-hidden="true"` while a turn works and `showSourceNow` holds, and has none when the source is locked, for a viewer, or when no source can be chosen. Add a stylesheet assertion (the `readFileSync` pattern of `review-css.test.ts`) for the two `.chat-source-reserve` rules.

## 2. Browser check

- [ ] 2.1 With the tester browser suites (`A11Y_BROWSER`, they skip silently otherwise), `tester-start-screen-motion` passes under reduced motion: no element moves more than 2 px between frames from the working dots to 1 s after the answer (no "bubble stepped 0,-42").
- [ ] 2.2 Without reduced motion the line still grows from height 0 over `motion-duration-reveal`, and the working row has no box.

## 3. Checks

- [ ] 3.1 `pnpm -r typecheck`
- [ ] 3.2 `pnpm lint`
- [ ] 3.3 `pnpm --filter @paneloom/frontend test`

## 4. Tester (black box, from the spec only)

- [ ] 4.1 Tests for "The Source line and reduced motion" (the widened window, 2 px per frame, including the replacement frame).
- [ ] 4.2 Tests for "The working row reserves the Source line": the box is empty, `aria-hidden`, as high as the Source line, only under reduced motion and only for a turn that will show the line.
- [ ] 4.3 Rebind the existing tests of #1067 to the new window.
