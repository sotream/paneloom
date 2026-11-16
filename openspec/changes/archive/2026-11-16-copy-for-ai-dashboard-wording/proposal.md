## Why

Reading the dashboard Copy for AI (#213) showed three wording faults. Its opening line says "dashboard widget" and "Its query and schema" over a text of many widgets. The source name and the schema are repeated in every widget block although they are usually the same. And when the person chose filters but the server applied none, the text says "No filters applied", which reads as if none were chosen.

## What Changes

- The dashboard text has its own opening: "Help me understand and check this dashboard. The query and schema of each widget are below; no data is included." The per-widget text keeps its line.
- `Source:` and `Schema:` are printed once after the filters line when every copied widget shares them; otherwise each widget keeps its own.
- When filters were chosen and none was applied to any widget the line is "Filters chosen but not applied to any widget: <the chosen filters>"; "No filters applied" stays for no chosen filter.
- The copy route's `parts` gains `source` and `schema` (additive; `forAi`, `sql` and the other `parts` fields are unchanged).
