Spec first. The code follows in one pull request, one commit per task, with no AI attribution. No prompt change, no billed run. Every brief runs `pnpm -r typecheck` (vitest does not typecheck) and the scoped tests of the changed files, with Node 26 on PATH, and a clean build before any browser run.

## 1. Spec

- [x] 1.1 This change: proposal, design, tasks, deltas (spec only)

## 2. Design system

- [x] 2.1 No new tokens: the code reads `motion-duration-transition`, `motion-ease-emphasized`, `motion-duration-reveal`, `motion-ease-reveal` and `motion-stagger` from the export (no `pending-tokens.css`, no literal duration or curve; a test fails on one); the export files untouched
- [x] 2.2 `chat.css`: the message list aligned to the end of the panel (`justify-content: flex-end` or equivalent), newest at the bottom, scrolling as now; stories and test
- [x] 2.3 A "draw in" style (used by both transitions and by the line under the name at 360 ms) (mask gradient, `mask-size` 400%, position 100% to 0%) with the reduced-motion variant (opacity only); no literal duration or curve
- [x] 2.4 `pnpm -r typecheck`

## 3. Frontend

- [x] 3.1 `screens/Dashboard.tsx`, `screens/start-screen.tsx`: the request goes before the motion; one "motion done" gate; once per dashboard; the timeline of items 5 to 10 (FLIP with the Web Animations API, same name element, bubble text cross-fade, field to the composer); reduced motion
- [x] 3.2 `chat/panel.tsx`: the first bubble and composer handover, the panel slide, the delayed texts, the answer and error held until the motion ends
- [x] 3.3 `screens/start-screen.tsx`: the first-source transition (cards out, new heading and line drawn in, field and idea cards in with `motion-stagger`, 8 px rise, reduced motion fades, focus in the field at once, the leaving step `aria-hidden`); the narrow-window sheet with the reduced-motion behaviour
- [x] 3.4 `docs/ui.md`, `CHANGELOG.md`
- [x] 3.5 `pnpm -r typecheck`, `pnpm check`, tester browser suites with `A11Y_BROWSER`; look for orphaned `cli.js serve` processes after the run

## 4. Tests (tester agent, from the specs only)

- [ ] 4.1 Black-box browser tests for every scenario of the three deltas (a clean build first; ALL the backend `tester-` files kept green): request fired before motion, opacity and transform sampled at 100, 200, 400, 640 and 800 ms, the answer not shown before 800 ms, an early error shown after the motion with the request back in the field, no replay on a later request, reduced motion with no transform, the line under the name and the placeholder drawn in, the narrow window with no transform, the message list aligned to the bottom with one message and with a long history; the first-source transition: card, heading, line, field and idea-card samples at the times of the scenarios, the illustration and name unchanged, reduced motion with no transform
- [ ] 4.2 Token tests for the five values (the export values and the computed custom properties)
