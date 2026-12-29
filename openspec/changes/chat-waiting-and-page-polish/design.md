## Context

`Dashboard.tsx` draws `IdeaCanvas` for an empty dashboard with a conversation and does not know the chat's messages (`chat/panel.tsx` holds them). Menu labels get `<wbr>` after `_ . -` (`MiddleText`), and browsers also break after a hyphen. `index.html` has `color-scheme: light dark`. View data gives "Sample values" the spare width of 1200 px.

## Decisions

Designer decisions from [#1271](https://github.com/sotream/paneloom/issues/1271), body and the comment "Design for points 3 and 4". Figma, PTD-Components, page "Dashboard & Ask AI": light 1115:20447, dark 1115:20653; "Ask AI · change source — screens" (907:20683, dark 907:20945).

### 3. The canvas while the AI waits for an answer

**Decision**
- While the last message of the AI is an unanswered question, the empty canvas shows no idea cards. The illustration stays where it is. Under it is one line in `body`, `text-subtle`, with no heading: "Answer in Ask AI, and your first widget will appear here." The heading "Start from an idea" goes together with the cards.
- Ideas stay available from the light bulb and "/".

**Why:** One request at a time.

**Rejected:** An empty canvas with nothing on it: it looks broken. Keeping the heading without the cards: "Start from an idea" would point to nothing.

### 4. "Source: …" next to "Change source"

**Decision**
- Remove the text "Source: <name>". Only the button stays: `Change source`, ghost, size s, with `chevron-down` at the right.
- It stands under the answers. Its text is on the same axis as the answer of the AI, so the button starts 8 px to the left of it.
- After another source is chosen, the name under the dashboard title changes. The chat does not repeat it.

**Why:** The name is already under the dashboard title, and the menu marks it with a check. The chevron means "opens a menu", as in "Add source". Without a border the button does not look like one more answer.

**Rejected:** The name on its own line: the third place with the same name. An underline: that is a link to another page. A border: it would look like one more answer.

### 5. Line breaks in the source menu

**Decision:** Break at a space first. Break after "_", "-" or "." only when a part without spaces is longer than the line.

(Context in the issue, no Why or Rejected: "Importer sales net gross 27-12-2026" breaks inside the date.)

### 6. Scrollbars

**Decision**
- `color-scheme` follows the theme chosen in Paneloom.
- Every scrollbar in the app is thin: `border-strong` on a transparent track, as `ScrollArea` already does.

**Rejected:** Hiding scrollbars: with a mouse nothing would show that there is more below.

### 7. The table of columns on a source page

**Decision**
- This table is as wide as its content too, at most the width of the page. "Sample values" is as wide as its longest value. When the table reaches the width of the page, the values are cut as today.
- The tables of one source still share the widths of their columns.
- This changes her rule of 5 Dec, where "Sample values" was the fill column. Figma, page "Settings & access": 1106:24925.

**Why:** Short samples leave half of the table empty.

**Rejected:** One fixed width for all three tables: each would be stretched or cut for the sake of the others.

## Engineering decisions

- **Unanswered question** = the latest stored assistant message has outcome `clarify` and its options were not removed by a source change. A running, failed or stopped turn does not change it, so cards do not flash. `chat/panel.tsx` reports it to `Dashboard.tsx` with a callback.
- **Chevron:** the `trigger: "button"` select (only the source picker uses it) gets `chevron-down`. `ChatSourceLine` loses its text and keeps the row and its reveal motion.
- **Breaking:** wrap each space-free word of a two-line label in an `inline-block` with `max-width: 100%`; the `<wbr>` and the middle cut stay.
- **Scrollbars:** `:root[data-theme="light"|"dark"] { color-scheme: ... }`, `light dark` otherwise; `* { scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent }` in the design-system CSS.
- **"Values are cut as today":** today each value is cut at 40 characters and the cell wraps. Kept.
- **Widths:** `pageColumnWidths` gets the samples text as the column's lines with no 280 cap; table `width: total; max-width: 100%; min-width: total - samples + 120`, frame not `--wide`. The 560 px minimum stays, spare to the last column. Value rules and Excluded rows are already as wide as their content.

## Open Questions

1. The waiting line says "your first widget". A dashboard whose widgets were all removed also shows it after a question. Default: the same line.
2. The AI's other questions (merge these spellings? remove this widget?) keep the idea cards. Default: only `clarify`, the AI's question in words.
3. Long samples at page width: default is today's (40 characters per value, the cell wraps). Alternative: one line ending in "…".
4. The tab strip hides its own scrollbar today. Default: unchanged.

## Mockup pass

- Waiting canvas 432 × 192 and no Ideas button; a source change keeps the question waiting; Escape closes the sheet; "no widgets yet" (mockup, owner 29 Dec).
