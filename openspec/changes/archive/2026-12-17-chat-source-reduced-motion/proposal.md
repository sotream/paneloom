## Why

Under `prefers-reduced-motion: reduce` the "Source: …" line under a chat answer still opens with `chat-source-in` (grid rows 0fr to 1fr, margin-top -6px to 0, `motion-duration-reveal`), so the answer bubble above it drifts up about 1 px per frame for about 0.6 s. `dashboard-start-screen` says that under reduced motion nothing moves: no transform, no resize. The designer decided on issue #1067 (https://github.com/sotream/paneloom/issues/1067#issuecomment-7802437981): reserve the line's space at once and fade the text in.

## What Changes

- Under reduced motion the Source line takes its final height in the first frame the answer is laid out, and only its opacity goes 0 to 1 over `motion-duration-fast`. The bubble, the log and the conversation do not move.
- Normal motion is unchanged (the line still grows in over `motion-duration-reveal`).
- No change to when the line is shown, to the Change source button or to the request it sends.

## Impact

- Specs: `chat-panel` ("A source change in the chat": one requirement added, "The Source line and reduced motion").
- Code: `packages/frontend/src/ui/ui.css` (a reduced-motion block next to `.chat-source`), a CSS test in `packages/frontend`, a browser check. No `panel.tsx` change is expected.
- Not in this change: a one-frame step (option 2) or an allowed resize in the spec (option 3), both rejected by the designer.
