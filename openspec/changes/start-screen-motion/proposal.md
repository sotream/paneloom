## Why

[#869](https://github.com/sotream/paneloom/issues/869) adds the motion of the switch from the start screen to the dashboard on the first request. #523 shipped that switch as instant ("For now the switch SHALL be instant"). The designer drew the motion: the chat travels (panel, name, first bubble, field to the composer), the rest appears or leaves where it is. The issue also anchors the conversation to the composer, always, and adds four motion tokens.

## What Changes

- The switch is animated once per dashboard, 800 ms, timeline of #869 items 5 to 10 (times, eases, distances exact). The request is sent before the motion starts; an answer or an error that arrives early is shown after the motion ends.
- Under `prefers-reduced-motion: reduce` there is no movement: the start content fades out and the end state fades in, `motion-duration-fast` each.
- The message list of the Ask AI panel is anchored to the bottom, next to the field (always, not only on the switch).
- Four motion tokens: `motion-duration-transition` 800 ms, `motion-ease-emphasized`, `motion-duration-reveal` 620 ms, `motion-ease-reveal`. Interim in `pending-tokens.css` until the designer's export has them. `motion-duration-base`, `motion-ease-exit` and `motion-duration-fast` exist already.
- The "instant switch" text of `dashboard-start-screen` and its reduced-motion scenario are modified; the "no part of the start screen fades under reduced motion" sentence of its accessibility requirement is modified (the start content now fades out).

No backend, no API change, no prompt change, no billed run. Consistent with [#868](https://github.com/sotream/paneloom/pull/868) (`ask-ai-panel-states`, #867): the "Working on your request" line, the three-dot "working" state and the error-with-request-back behaviour are defined there and only referenced here.

## Capabilities

### Modified Capabilities

- `dashboard-start-screen`: "On send the page switches to the dashboard layout" (the motion), "Accessibility of the start screen" (reduced motion).

### Added to existing capabilities

- `chat-panel`: the message list is anchored to the composer.
- `theme-tokens`: the four motion tokens of a change of mode and their interim home.

## Impact

`packages/frontend` (`screens/Dashboard.tsx`, `screens/start-screen.tsx`, `chat/panel.tsx`), `packages/design-system` (`pending-tokens.css`, `chat.css`, a motion helper), `docs/ui.md`, `CHANGELOG.md`.
