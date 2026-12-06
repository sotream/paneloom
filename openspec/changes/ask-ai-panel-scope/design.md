## Context

Part 3 of 3 of [#867](https://github.com/sotream/paneloom/issues/867). Figma: page "Dashboard & Ask AI", frames "Ask AI · selected widget", "· errors, collapsed, view only". Components: `ScopeChip` (new), `ChatPanel` (`showScope` new). Her text wins over the frames.

## Decisions

### Designer decisions ([#867](https://github.com/sotream/paneloom/issues/867), items 20 to 25)

**Decision (20): the ScopeChip.** Type glyph 16 + title + × (new component). A click on the glyph or the title scrolls to the widget and peeks it (as 14); on hover the border becomes `text-muted`. Placeholder "Describe a change to this widget" (as now).
Why: none stated.
Rejected: none stated.

**Decision (21): a scoped message shows its widget.** Above the text in the bubble: glyph 12 + title, `caption`, `text-subtle`. Backend: return the widget's title and `type` with a person's message that has `widgetId` (from the version the message was on if the widget is gone; else no line).
Why: none stated.
Rejected: none stated.

**Decision (22): scope rules stay as now.** When the selected widget leaves the dashboard (Undo, History, removal) the chip goes with no message. A request already sent keeps its widget when the selection changes. A request to add a widget while one is selected gets the model's text answer, no extra button.
Why: "as now".
Rejected: none stated.

**Decision (23): the collapsed panel.** While the AI works, the pulsing `accent-fill` dot on the Ask AI button; an answer or an error that came while collapsed shows the unread dot. Please check in the build that the two read apart (same dot, only the pulse differs).
Why: none stated.
Rejected: none stated.

**Decision (24): view only.** The line instead of the field stays; change rows still scroll and peek, "Version N" still opens History; no Undo, Apply, options or Retry.
Why: none stated.
Rejected: none stated.

**Decision (25): author and widget on one caption line.** Author and widget share one caption line above the bubble text: "Olena · ▤ Revenue by country"; no name on your own messages; a message sent with an access token shows the token's name.
Why: none stated.
Rejected: none stated.

### Engineering decisions

- **`widget` is derived on read, not stored.** The route looks the widget up in the current version, else in the version the message was sent on. To know that version, a user message stores its base version in a new nullable column; messages from before fall back to the newest version created at or before the message's time. No backfill. The model's history does not include it, so no prompt text changes.
- **Peek on a selected widget.** The shell lets `selected` win over `peek`, so a chip click is visibly a scroll (see Open question 1).
- **The chip reuses the type-to-icon map of the change row** (`ChatChangeRow`, part 2) when it is built; if part 2 is not merged yet, the same map is added in `Chat.tsx` and part 2 reuses it. One map, one place.
- **The dots are the same element** (`.pl-chat__unread`) with a `data-working` attribute for the pulse, so "same dot, only the pulse differs" holds by construction.

## Open questions

1. **Chip peek on a selected widget.** The widget the chip names is selected, and `selected` wins over `peek` in "Peek" of `widget-shell`, so a peek is not visible. Default: the click scrolls only (the peek is set and invisible). If she wants a visible cue, it is a new rule for the shell.
2. **`showScope` on `ChatPanel`.** She lists it as new and says no more. Default: an optional boolean that shows the scope slot above the message box; absent or false shows none (the start screen and view only).
3. **Reduced motion.** The working dot and the unread dot must read apart without the pulse. Default: the working dot fades slowly (`pl-dot-fade`, as the step dot does), the unread dot is still.
4. **An error while collapsed.** She says "an answer or an error". A request that failed (any failure) while collapsed shows the unread dot; a Stop does not (the person pressed it). Default as stated.
5. **Own message with the same author on another device.** `actor.you` is by the signed-in identity. A token's own messages are "you" for that token only. Default: the name shows for everyone except the sender.
6. **Chip and a gone widget.** The chip goes when the widget leaves, as now; the `widget` line of old messages follows "A person's message carries its widget".
7. **Base version for older messages.** The fallback by time can name the wrong version if two saves fall in the same instant. Default: accept it, a message with no found widget has no line.
8. **The Version history from view only.** Default: it opens read-only as for any viewer (the page already allows it).
9. **Collapsed, a request that was Stopped.** No dot (nothing arrived). Default: none.
