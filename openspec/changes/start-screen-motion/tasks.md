Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt change, no billed run. Every brief runs `pnpm -r typecheck` (vitest does not typecheck) and the scoped tests of the changed files, with Node 26 on PATH.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Design system

- [ ] 2.1 `pending-tokens.css`: `--motion-duration-transition: 800ms`, `--motion-ease-emphasized: cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-duration-reveal: 620ms`, `--motion-ease-reveal: cubic-bezier(0.4, 0, 0.2, 1)`; a test that fails and names the file when the export has them; the export files untouched
- [ ] 2.2 `chat.css`: the message list aligned to the end of the panel (`justify-content: flex-end` or equivalent), newest at the bottom, scrolling as now; stories and test
- [ ] 2.3 A "draw in" style (mask gradient, `mask-size` 400%, position 100% to 0%) with the reduced-motion variant (opacity only); no literal duration or curve
- [ ] 2.4 `pnpm -r typecheck`

## 3. Frontend

- [ ] 3.1 `screens/Dashboard.tsx`, `screens/start-screen.tsx`: the request goes before the motion; one "motion done" gate; once per dashboard; the timeline of items 5 to 10 (FLIP with the Web Animations API, same name element, bubble text cross-fade, field to the composer); reduced motion
- [ ] 3.2 `chat/panel.tsx`: the first bubble and composer handover, the panel slide, the delayed texts, the answer and error held until the motion ends
- [ ] 3.3 `docs/ui.md`, `CHANGELOG.md`
- [ ] 3.4 `pnpm -r typecheck`, `pnpm check`, tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. Tests (tester agent, from the specs only)

- [ ] 4.1 Black-box browser tests for every scenario of the three deltas: request fired before motion, opacity and transform sampled at 100, 200, 400, 640 and 800 ms, the answer not shown before 800 ms, an early error shown after the motion with the request back in the field, no replay on a later request, reduced motion with no transform, the message list aligned to the bottom with one message and with a long history
- [ ] 4.2 Token tests for the four values
