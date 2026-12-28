## Context

`styles/activity.css` sets `width: max-content` with a 400 px Event column, inside the shared frame (`styles/alerts.css`, at most 960 px, `overflow-x: auto`).

## Decisions

Designer decisions from [#1263](https://github.com/sotream/paneloom/issues/1263) (comments of 27 Dec). Figma (PTD-Components, Settings & access): dark 1092:4205, light 1092:4504.

### 1. Width of the table

**Decision**
- The table is always 960 px, with fixed columns (padding included): Time 56, By 128, Where 176, Status 112, Took 64, chevron 52. Event takes the rest, about 370.
- By, Where and Status wrap to two lines, then "…" with the full text in the tooltip.
- In a narrower window Event shrinks to 240 first. Below that the table scrolls, and the chevron stays pinned at the right. The same pinning for ⋯ in Alerts and Reports.
- The other tables keep their rule: a column is as wide as its longest value.

**Why:** Older events load later, so the longest value is not known. With widths by content, the columns can move after each "Load older events".

**Rejected:** A wider frame (1200): wide tables are hard to read.

### 2. The name of a removed rule

**Decision:** Keep the name out of the log. Write the count: "Value rule removed (3 spellings) in “channel”". New entries only.

**Why:** Names can be data about people, and the log cannot be edited. The count still tells most removals apart.

**Rejected:** The name for admins only: the copy stays in the store and in its backups.

### 3. A new source

**Decision:** "Source added", with the type on the second line: "CSV". Not "Source changed" with "Added (CSV)".

**Why:** The dashboard events say what happened in the first line. Adding a source is not a change of it.

**Rejected:** Splitting the Event filter for it: the filter stays as it is.

## Engineering decisions

- **960 px is the frame** (border included), as for every page table.
- **CSS only:** `table-layout: fixed; width: 100%; min-width: 828px` (588 px of fixed columns + 240), widths on the header cells, the wrap `width: 100%`. Two lines with `line-clamp: 2`; the tooltip is the native `title`, as other cut cells.
- **Pinned cells:** `position: sticky; right: 0` with an opaque background that follows the row (default, hover, open, header band). In Alerts and Reports the pinned cell sits above the row's stretched link, so a click on its empty part does not open the row.
- **Shared `.pl-jobs__menu` rule:** Webhooks gets the same pinning.
- **Details row:** unchanged; it spans the table, so it scrolls with it.
- **Count** = `rule.values.length` at removal. The existing second-line pattern in `activity-texts.ts` already drops " (source)" from the new text.
- **"Source added"** is told by the stored text ("Added source …"), so old entries read the same way. The entry kind stays `settings`, so the Event filter lists it under "Settings changed".

## Open Questions

None.
