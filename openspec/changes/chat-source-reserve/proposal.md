## Why

Regression from `chat-source-reduced-motion` (issue #1067, implemented in #1115). Under `prefers-reduced-motion: reduce` the Source line (42 px with its -6 px gap) now has its full box in the frame where the answer replaces the working dots. The log is bottom-anchored, so the request bubble steps up 42 px in one frame; `tester-start-screen-motion` reports "bubble#13 stepped 0,-42 at 150 ms". This breaks the no-jump rule of `dashboard-start-screen`. The requirement "The Source line and reduced motion" only looked at frames from the first answer frame, so it missed the step.

## What Changes

- Under reduced motion, while a turn works and its answer will carry a Source line, the working row holds an empty box, hidden from assistive technology, as high as the Source line. The answer replaces it with no change in height (the designer's option 1 on #1067, "reserve the space").
- The scenario window of "The Source line and reduced motion" starts at the working dots and ends 1 s after the answer; no element moves more than 2 px between two frames.
- The requirement is split in two to stay under 500 characters: MODIFIED for the old one, ADDED for the reserved box.
- Normal motion is unchanged.

## Impact

- Specs: `chat-panel` (one MODIFIED, one ADDED requirement).
- Code: `packages/frontend/src/chat/panel.tsx`, `packages/frontend/src/ui/ui.css`, a unit test, a browser check.
