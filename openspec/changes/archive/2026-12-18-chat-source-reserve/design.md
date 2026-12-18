## Context

Issue #1067 (https://github.com/sotream/paneloom/issues/1067), regression of #1115. `panel.tsx` mounts the Source line in the render that removes the working row (`showSource = showSourceNow && !turn && !!id`). Under reduced motion `ui.css` gives the line its final box at once (`.chat-source { animation: pl-in-fade ... }`, `.chat-source__inner { animation: none }`), so the log, pinned to its end, grows by 42 px in one frame and the request bubble steps up.

## Decisions

**Decision:** reserve the space while waiting. Under reduced motion, when a turn works and `showSourceNow` is true, the working row gets an empty box, `aria-hidden="true"`, with the height of the Source line plus its margin (the same value as `.chat-source`, no second number). The answer replaces the row and the line takes the box's place, so the height does not change. This is the designer's option 1 on #1067 ("reserve the space").

**Why:** the designer's rule is that nothing moves under reduced motion, and the no-jump rule of `dashboard-start-screen` holds everywhere. A reserved box is the one fix that keeps both.

**Rejected:** go back to the linear growth under reduced motion. It spreads the 42 px over frames of 1 to 2 px, but it moves the bubble for 0.6 s, which contradicts the designer's "nothing moves".

## Choices where the issue is silent

- Only the height is reserved; the box is empty and has no text, so assistive technology sees nothing.
- The box exists only for a turn that will show the line. A turn with no Source line (locked source, viewer, a dashboard that has a widget) keeps its row as before.
- The reduced-motion state is read in CSS (`@media`), so the box is in the DOM always but takes height only under reduced motion; no JS media query.
