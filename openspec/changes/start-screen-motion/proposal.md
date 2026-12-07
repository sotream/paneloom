## Why

[#869](https://github.com/sotream/paneloom/issues/869) adds the motion of the switch from the start screen to the dashboard on the first request and, in the same language, the motion of the first source being added (data step to the field with ideas). #523 shipped that switch as instant ("For now the switch SHALL be instant"). The designer drew the motion: the chat travels (panel, name, first bubble, field to the composer), the rest appears or leaves where it is. The issue also anchors the conversation to the composer, always, and adds four motion tokens.

## What Changes

- The switch is animated once per dashboard, 800 ms, timeline of #869 items 5 to 10 (times, eases, distances exact). The request is sent before the motion starts; an answer or an error that arrives early is shown after the motion ends.
- Under `prefers-reduced-motion: reduce` there is no movement: the start content fades out and the end state fades in, `motion-duration-fast` each.
- The message list of the Ask AI panel is anchored to the bottom, next to the field (always, not only on the switch).
- The mask reveal applies to every text that appears in place in these transitions (the designer's answer on #869 item 3), including the line under the dashboard name.
- New transition "the first source is added": the two source cards fade out and rise 8 px, the new heading and line are drawn in, the field and the idea cards fade in and rise 8 px, `motion-stagger` apart; nothing travels. Reduced motion: fades only. On a narrow window the first switch follows the reduced-motion behaviour (her answer).
- No new tokens: the designer's export of 6 December has `motion-duration-transition`, `motion-ease-emphasized`, `motion-duration-reveal`, `motion-ease-reveal` and `motion-stagger`; `pending-tokens.css` is gone and nothing interim is added.
- The "instant switch" text of `dashboard-start-screen` and its reduced-motion scenario are modified; the "no part of the start screen fades under reduced motion" sentence of its accessibility requirement is modified (the start content now fades out).

No backend, no API change, no prompt change, no billed run. Consistent with [#868](https://github.com/sotream/paneloom/pull/868) (`ask-ai-panel-states`, #867): the "Working on your request" line, the three-dot "working" state and the error-with-request-back behaviour are defined there and only referenced here.

## Capabilities

### Modified Capabilities

- `dashboard-start-screen`: "On send the page switches to the dashboard layout" (the motion), "Accessibility of the start screen" (reduced motion), and the added "The first source is added".

### Added to existing capabilities

- `chat-panel`: the message list is anchored to the composer.
- `theme-tokens`: the exported motion tokens of a change of mode are used with no literal value.

## Impact

`packages/frontend` (`screens/Dashboard.tsx`, `screens/start-screen.tsx`, `chat/panel.tsx`), `packages/design-system` (`chat.css`, a motion helper), `docs/ui.md`, `CHANGELOG.md`.
