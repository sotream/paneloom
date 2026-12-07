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

**Decision (23): the collapsed panel.** While the AI works, a mark on the Ask AI button; an answer or an error that came while collapsed shows the unread dot. Replaced by her answer 18 below (the mark is three dots, not one pulsing dot).
Why: none stated.
Rejected: none stated.

**Decision (24): view only.** The line instead of the field stays; change rows still scroll and peek, "Version N" still opens History; no Undo, Apply, options or Retry.
Why: none stated.
Rejected: none stated.

**Decision (25): author and widget on one caption line.** Author and widget share one caption line above the bubble text: "Olena · ▤ Revenue by country"; no name on your own messages; a message sent with an access token shows the token's name.
Why: none stated.
Rejected: none stated.

### The designer's answers on #867 (6 Dec, 18:09)

Defaults confirmed as settled: 16 (the selected widget wins over peek, so a click on the chip only scrolls; no new shell rule), 17 (`showScope` is an optional boolean that shows the scope slot above the message box; absent or false shows none), 19 (an error that arrives while collapsed sets the unread dot; Stop does not).

**Decision (answer 18): the "working" mark and the "unread" mark.** They differ by shape, not only by motion. "Working" is three dots (4 px each, 2 px apart, `accent-fill`), as in a messenger's typing indicator: they fade in turn while the AI works; under reduced motion all three stay still. "Unread" stays one filled dot, as now. On the collapsed rail the three dots sit in the same corner of the Ask AI button as the unread dot, on a small `surface-default` plate (radius 5, padding 3). The same three dots replace the single pulsing dot in the status line "Working on your request" (`ask-ai-panel-states`), so "working" looks the same in the panel and on the rail, and one dot always means "unread". This also replaces item 23 of the issue ("check in the build that the two read apart").
Why: with the pulse as the only difference the two are the same dot in a screenshot, under reduced motion and at a glance. Three dots are read as "in progress" without explanation.
Rejected: only the pulse; a ring for "working" (reads as a state of the button, not as activity).

Source: [#867](https://github.com/sotream/paneloom/issues/867), her comment of 6 Dec 2026.

### Engineering decisions

- **`widget` is derived on read, not stored.** The route looks the widget up in the current version, else in the version the message was sent on. To know that version, a user message stores its base version in a new nullable column; messages from before fall back to the newest version created at or before the message's time. No backfill. The model's history does not include it, so no prompt text changes.
- **Peek on a selected widget.** The shell lets `selected` win over `peek`, so a chip click is visibly a scroll only (settled, answer 16).
- **The chip reuses the type-to-icon map of the change row** (`ChatChangeRow`, part 2) when it is built; if part 2 is not merged yet, the same map is added in `Chat.tsx` and part 2 reuses it. One map, one place.
- **Two marks, one corner.** The working mark is the `ChatWorkingDots` component of `ask-ai-panel-states` on a `surface-default` plate (radius 5, padding 3) at the button's top right corner; the unread dot stays `.pl-chat__unread`. Whichever change is built first adds `ChatWorkingDots`.

## Open questions

Not asked in #867; the defaults stand until she says otherwise.

1. **Own message with the same author on another device.** `actor.you` is by the signed-in identity. A token's own messages are "you" for that token only. Default: the name shows for everyone except the sender.
2. **Chip and a gone widget.** The chip goes when the widget leaves, as now; the `widget` line of old messages follows "A person's message carries its widget".
3. **Base version for older messages.** The fallback by time can name the wrong version if two saves fall in the same instant. Default: accept it, a message with no found widget has no line.
4. **The Version history from view only.** Default: it opens read-only as for any viewer (the page already allows it).
5. **Collapsed, a request that was Stopped.** No dot (nothing arrived). Default: none (now also in the spec).
