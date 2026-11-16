## Why

An audit of the dashboard menu's "Copy for AI" found four faults. The text is the per-widget texts joined by `---`, so the opening line and the generation request are repeated for every widget and the dashboard's own title is not in it. The dashboard filters the person has chosen are not in it either (the inspector's per-widget Copy for AI applies them). One widget that fails (a rejected query, a timeout of the schema read) fails the whole copy with "Could not copy". And the clipboard write begins after the answers arrive, which Safari refuses (the write must start in the click).

## What Changes

- The dashboard text puts `Dashboard: <title>`, the opening line, the generation `Request:` lines (once, not repeated) and one filters line ("Filters (chosen by the person viewing the dashboard, not part of the widgets): ..." or "No filters applied") at the top, then each widget.
- The dashboard menu sends the chosen filters with every copy request, as the inspector does. The filters line lists what the server applied.
- A widget whose copy failed is the line `Widget "<title>": could not be copied (<class>)`; "Could not copy" is for the case where every widget failed.
- The clipboard write starts in the click with a promise-valued `ClipboardItem`, with `writeText` where `ClipboardItem` is missing. This also covers Copy link.
- `POST /api/v1/dashboards/{id}/widgets/{widgetId}/copy` answers an additional `parts` object. Additive: `forAi` and `sql` are unchanged.
- No change to what the text holds: no row, no sample, hidden columns out, a viewer may copy.
