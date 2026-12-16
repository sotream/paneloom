## Context

Designer decisions from issue #1081 (https://github.com/sotream/paneloom/issues/1081). Today the list pages use four width systems that do not line up: `.screen` centred at 1400, `.screen--page` left at 1200, `.screen--tabbed > .pl-tabs` fit-content 720 to 1200, `.start` centred at 720. On Monitoring and Settings the line under the tabs ends where the current table ends, so it moves on every tab, and the tab's action (New report, Create token, Add webhook) sits at the end of that line, at a different x on every tab. On Sources, Add source hangs over an empty column when there are one or two cards. Three layouts were checked on the real build at 1440 and 2560, light and dark.

Out of scope: the dashboard canvas, the run history panel (stays 440 px over the list with `shadow-popover`), the top bar, the values of `layout-page-inset`.

## Decisions

### 1. The tab line runs the full width

**Decision:** On Monitoring and Settings the line under the tabs runs from `layout-page-inset` on the left to `layout-page-inset` on the right (40 to 1400 at 1440, 40 to 2520 at 2560). The first tab has no left padding: its text and its indicator start on the inset line.

**Why:** It is the edge of the page's navigation, not of the content; full width it reads like the top bar above it, and it never moves when the tab changes.

**Rejected:** The line as wide as the table (today: it moves). The line as wide as a fixed 960 frame (looked uneven against the right inset).

### 2. No action in the tab bar; one toolbar row, aligned left

**Decision:** `Tabs` holds the tabs only (the `action` slot and the narrow icon-only action are removed). Every list page has at most one toolbar row above its content, starting on the inset line, in this order: the action, then search and filters, then the count, then Sort. Nothing aligned right. The action keeps its label at every width.

| Page / tab | Action | Count (label, text-muted) |
| --- | --- | --- |
| Alerts | none | "5 alerts · 1 triggered · 1 failing" |
| Reports | New report | "3 reports" |
| Access tokens (admin) | Create token | "5 tokens · 3 active" |
| Webhooks | Add webhook (admin, webhooks on) | "2 destinations" |
| Activity | none | none (filters as today) |
| Sources | Add source (admin) | "2 sources" |
| Dashboards | none | count and Sort move right after Source |

No toolbar row while the list is empty, loading or failed; the action is then in the empty state only.

Spacing: tab bar to first row 32 (48 to an empty state); intro text to toolbar row 24; toolbar row to table 12; toolbar row to card grid 24.

**Why:** The left edge is the only stable one. The right edge depends on the table's width or the number of cards, so anything tied to it hangs somewhere, worst on wide screens. One reading order on every page.

**Trade-off we accept:** the main action is not in the right corner, where people may look by habit. Our toolbar rows are not crowded, the action is first and right next to the content, so it is easy to see. The risk of not finding a button that hangs at an unclear place is bigger than the risk of an unusual place; and a full-width row with the button on the far right would be even harder to catch.

**Rejected:** The action on the tab line (today). The action above the table's right edge (moves with the table). A surface ("sheet") behind the content: it made the empty space right of narrow tables visible.

### 3. One look for every page table

**Decision:** Alerts, Reports, Webhooks, Activity, Access tokens and View data: a 1 px `border-default` frame with `radius-widget`; the header row (column labels) is a compact band on `surface-sunken` inside the frame; body rows have no fill (hover and selected keep theirs); no divider under the last row, the frame closes it. The frame's left edge is on the inset line; text is inside by the cell padding. Tables keep their natural width (`page-table-widths`), at least 560 px (so the toolbar row fits), at most 960 px. A table narrower than 560 gives the spare width to the column before ⋯, so ⋯ stays at the right edge (in Figma `WebhookRow` is now 558 wide with Secret growing).

**Why:** The table is clearly defined at its edges and the toolbar row rests on it; the band sets the labels apart, the frame keeps it one table. Figma had several table looks, now one.

**Rejected:** Borderless rows with a 12 px bleed (today). A frame without the header band (labels got lost). Stretching tables to 100% (wide tables with few columns are hard to scan).

### 4. Settings lists are framed too

**Decision:** The `SettingsRow` lists of General and Data & privacy are in the same frame (no header band), at most 720 px wide. A section heading ("What goes to the model" and its line) stands above the frame, on the inset line. No `-12px` bleed anywhere.

**Why:** One look for every list of rows on these pages; every edge starts on the inset line.

**Rejected:** The bleed (dividers at 28, text at 40); unframed rows.

### 5. The empty state is centred on the page

**Decision:** An `EmptyState` is centred between the insets of the page, on tabbed pages and on Dashboards and Sources.

**Why:** It replaces the whole page. The sideways shift between "empty" and "a table" is normal for this kind of interface and a small price for never asking "why is this off-centre".

**Rejected:** Centred in the 960 frame; centred in a block as wide as the table (today).

### Widths

Tables and settings forms on Monitoring and Settings: at most 960 px, from the inset; intro text and settings lists at most 720. 960 is a limit, never drawn: a local measure in `ui.css` is enough, no token. Dashboards, Sources and the source page keep 1200.

## Figma

PTD-Components, version "16 Dec: one table look..." (dark versions sit next to each):

- Reports: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=472-11058
- Alerts: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=472-10827
- Alerts empty: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=649-25169
- Run history (report): https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=660-26151
- Webhooks: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=472-11343
- Access tokens: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=773-8181
- Access tokens, 390: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=843-9452
- Activity: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=662-26550
- Data & privacy: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=775-8835
- General: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=773-7926
- Sources: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=415-4930
- Dashboards: https://www.figma.com/design/W4Mo7g2KGL29K7iuzp0V5u/PTD-Components?node-id=853-8298

## Designer's side note

On main the Revoke button on Access tokens overflows its 72 px column past the table's edge. The new table frame takes care of it, but it is worth a check (a scenario in "One table look on every page table" pins it).

## Defaults taken where the issue is silent

These are ours, not the designer's; to show her on #1081.

- Counts: "1 report", "1 token", "1 destination", "1 source" for one; a zero part ("0 triggered") is left out of Alerts and Access tokens counts. "failing" counts jobs in the `error` state, "triggered" the `triggered` state, "active" the tokens not revoked and not expired.
- Sources shows the toolbar row with the count alone for an editor and a viewer; the other pages show a count whenever their list has an item.
- Below 640 px the toolbar row wraps, items still from the inset line, `space-2` apart. On Dashboards narrow: search full width, then Source and Sort side by side from the left, then the count (the old right-aligned Sort goes left).
- Activity: toolbar row to table is 12 (was 24), as for every table.
- A table wider than 960 px (many long columns) scrolls sideways inside its frame, as tables already do.
- "Column before ⋯" is, on Access tokens, the column before the Revoke column.
- View data's table gets the look and the 560 minimum, but keeps its fill column (Samples) and the 1200 px of its page.
- The replacement result Notice of Sources sits after "Add source" and the count in the toolbar row (it was left of the button).
- Tabs below 640 px: the tabs scroll sideways as before; the narrow icon-only action is gone with the slot.
