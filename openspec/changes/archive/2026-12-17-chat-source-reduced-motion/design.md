## Context

Source: the designer's issue #1067, "Reduced motion: how the chat 'Source' line appears" (https://github.com/sotream/paneloom/issues/1067), her answer at https://github.com/sotream/paneloom/issues/1067#issuecomment-7802437981.

Today `.chat-source` in `packages/frontend/src/ui/ui.css` runs `chat-source-in` (grid-template-rows 0fr to 1fr, margin-top -6px to 0, opacity 0 to 1) over `--motion-duration-reveal`, and `.chat-source__inner` is clipped while it runs. `ChatPanel` mounts the line in the same render in which the turn settles, and pins the log to its end for 750 ms while the line grows. A plain fade of the current element would put the 42 px line in at full height in one frame, and the bottom-anchored bubble would jump.

## Decisions

Copied from the issue.

**Decision:** option 1. Under reduced motion, reserve the space of the "Source: …" line as soon as the answer bubble is laid out, then fade the text in (`motion-duration-fast`). Nothing moves and nothing jumps.

**Why:** the spec says nothing moves under reduced motion, and the no-jump rule holds everywhere. Option 1 is the only one that keeps both. The layout change is small: the answer takes its final height at once instead of growing into it.

**Rejected:** option 2 (a one-frame step of 42 px breaks the no-jump rule); option 3 (keeping the slow open writes an exception into a rule that has none).

## Choices where the issue is silent

- The line is mounted in the same render as the settled answer, so "as soon as the answer bubble is laid out" is the first frame of the answer; no change to `panel.tsx` is needed. Under reduced motion the element has its final box from the start and only `opacity` animates.
- Evidence that the bubble and the line appear in the same frame: in `packages/frontend/src/chat/panel.tsx` the settled answer is added by `setMessages([... r.user, r.assistant ...])` and `setTurn(undefined)` one after the other in the same async step after `await api.sendChat`; React batches them into one render. `showSource = showSourceNow && !turn && !!id` is true in that render, and the line is rendered inside the answer's `ChatMessage` (`last?.m.id === m.id && showSource && sourceChange`). So no frame has the answer without the line's box. Before that render the bubble shows the working dots (`turn.status === "thinking"`, same `asKey`); its change to the answer is the answer's own height, not part of this change. A reload of a stored conversation renders the messages and the line together too. The one path where the line could mount later than the bubble is `showSourceNow` turning true after the answer (the sources list arriving late, a source added, an editor role change); that is not in this change.
- The fade reuses the design system's `pl-in-fade` keyframe, with `motion-ease-standard`, as the other reduced-motion fades do.
- Text that is not yet visible stays in the accessibility tree and in the tab order as before; opacity does not hide it. The fade is short enough (`fast`) that this is not a problem.
