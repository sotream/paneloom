## Context

The audit table has `source_id` (no foreign key) and `GET /runs` already returns `sourceId`; the screen ignores it. Activity is `screens/Activity.tsx`, shown by `Settings.tsx`; Monitoring is `screens/Alerts.tsx`.

## Decisions

Designer decisions from [#1263](https://github.com/sotream/paneloom/issues/1263).

### 1. Place

**Decision**
- Activity becomes the last tab of Monitoring: Alerts, Reports, Activity. Still for admins only.
- `#/settings/activity` opens the new place.
- The ⋯ menu of a source card gets "Activity" (admin). It opens the log filtered by that source.

**Why:** Settings is where people change things. Monitoring is where they see what happened.

**Rejected:** an item in the top bar: a rare page for one role.

### 2. Sources in the log

(No Why or Rejected in the issue. Context there: source events are stored with `sourceId` but shown as "Settings changed" with "—", so the log looks like a log of dashboards only.)

**Decision**
- The column "Dashboard" becomes "Where": the name of the dashboard or of the source. "—" only when the event belongs to neither.
- The second filter has "Everywhere", then two groups: Dashboards and Sources. The API needs a `sourceId` parameter.
- Event names say what happened to what, and the second line does not repeat them: "Deleted" becomes "Dashboard deleted" and "Source deleted"; a change of a source, its value rules included, is "Source changed", apart from "Settings changed".

## Question to Engineer: can a removed rule's name be in the log?

**Answer: technically yes, recommended no.** `value-rules` "Every change of a rule is in Activity" keeps it out on purpose:

- A rule's name is data from the source: it is typed by a person or is one of the column's spellings (a city, possibly a person's or a customer's name). `audit-log` says an entry holds no sample values.
- The log cannot be edited or deleted, and entries stay after the source is deleted. A column hidden later would still show its data there, while the source page lists no spelling for hidden columns.
- Admin-only reading does not remove the copy in the store and its backups.

**Default: keep the name out**, so three removals in one column still look alike (time and author tell them apart). A middle way with no data value: "Value rule removed (3 spellings) in “channel”" (a count, as "added" already has; new entries only). Not in this change.

## Engineering decisions

- **Second line** (display mapping in `activity-texts.ts`; old entries get it too):

| Stored text | Line 2 |
|---|---|
| `Deleted dashboard T` | none |
| `Deleted dashboard T, and N alerts and reports` | `With N alerts and reports` |
| `Deleted source S with N dashboard(s)` | `With N dashboard(s)`, none for 0 |
| `Added source S (Type)` | `Added (Type)` |
| `Renamed source O to N` | `Renamed O to N` (both names: Where shows today's name) |
| value rule texts `...” (S)` | without ` (S)`; "(suggested by AI)" stays |
| `Replaced the file of S (...)` | the text inside the brackets |
| anything else (access, job, failures) | as stored |

- **Where priority**: a source event shows the source even when the entry also has a dashboard, else the source name would be lost from the row.
- **"Source changed"** is `settings` with a `sourceId`; this includes "added".
- **Filter groups**: the existing `suggested`/`rest` sections of `SearchableSelect` (`leading` is "Everywhere"); values are `d:<id>` and `s:<id>`. While searching the list is flat, as every searchable select (`form-components`).
- **Menu link**: `?source=<id>` is applied once and dropped from the address, like `?widget=`.
- **Source filter** returns everything with that `source_id`, queries of its dashboards included. Job and notification entries have no source and do not appear under it.
- **No index**: admin-only reading; `dashboardId` has none either.
- **Spec shape**: long living requirements are extended or replaced by new short ones, not restated. Where they say "Settings → Activity" or "Dashboard" (column, filter), this change wins.
- **Small copy**: search placeholder "Search dashboards and sources", no match "Nothing matches".

## Open Questions

- A newly added source reads "Source changed". Default: yes, as the issue lists "added" among the events; the second line says "Added". Alternative: "Source added".
- The Event filter still offers "Deleted" and "Settings changed" (the latter also lists "Source changed" rows). Default: unchanged. Alternative: relabel, or split with a further API parameter.
