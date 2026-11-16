## Context

Baseline: main 08a87fe. The compiler (`packages/data`) emits SQL on one line with `$n` parameters; `result.sql` carries it to the Query tab, which collapses to 5 lines (never, as there is one). The copy route builds `sql` by filling parameters (`sqlForReading`) under a header line and `forAi` around it.

## Decisions

1. **Display form is a re-layout, never a rewrite.** `displaySql(sql: string): string` lives in `packages/data` next to the compiler, is pure and has no database or model. It only replaces the single spaces between clauses with newlines and indentation; every other character, token and quoted identifier stays. Removing all whitespace runs from the display form SHALL give the same string as removing them from the input. The executed SQL (`Compiled.sql`, what the audit stores, what runs) is not touched, and the existing compiler expectations pass unchanged.
2. **Layout.** `SELECT` then one select item per line, indented two spaces, commas at the end of the line; then `FROM <table>`; `WHERE <first>` and each following `AND` on its own line, indented two spaces under `WHERE`; `GROUP BY`, `ORDER BY` (items split like the select list) and `LIMIT` each on a line of their own. Splits happen only at nesting depth 0 and outside quoted identifiers and string literals, so a function call such as `date_trunc($1::text, "created_at")` or `COUNT(*)` stays on its line. A statement with a shape the function does not recognise (a subquery, `UNION`) is returned unchanged.
3. **Where it is used.** The backend adds `displaySql` next to `sql` in the run result (live run and stored run). The Query tab shows `displaySql` and the Parameters list as today (`$n` stays in the display form). The copy route fills parameters into the display form for both `sql` and `forAi`. The frontend does not import `packages/data` (it pulls Node dependencies), hence the field.
4. **Copy SQL is SQL only (designer).** `sql` has no header line. `forAi` keeps a note before the SQL block: `The SQL below is for reading, not for running as is.`
5. **"What it shows".** `forAi` gets a "What it shows" block. Order: opening line, request lines, `Widget: <title>`, `What it shows:` with one `- <key>: <line>` per non-empty entry of `queryDetails` (Period, Filters, Aggregation, Grouping, Sort, Limit), assumptions, the SQL note and SQL, source, schema. No model, no new contract field, no row or sample value.
6. **Show all becomes a table switch (designer).** On a `BarChart`, "Show all" in `DataNote` switches the same widget to the design-system `DataTable` of every fetched row (columns from the run result, headers are the aliases, cells formatted as the existing table formats), with the note "All <n> rows" and the action "Show as chart". "Show as chart" returns to the chart. The expanded-bars state and its note "All 16 categories, largest first" / "Show top 7" go away. The state is `useState` of the widget (lost on reload and when the widget's props change), never saved or sent, as before. `DataTable` widgets keep their own "Show all" / "Show fewer".
7. **Polarity naming.** The contract keeps `neutral` (stored dashboards use it). `docs/catalog.md` states that the designer's `none` is `neutral`.
8. **Shadcn Tabs: not switched.** The project has no shadcn or Radix; the hand-written `Tabs` follows WAI-ARIA and matches the Figma measures. Adding a UI kit for one component would add a dependency, a theme layer and a second source of tokens.

## Risks / Trade-offs

- A layout function over SQL text can drift from the compiler's output. Mitigation: the invariant in decision 1 is a property test over every compiler fixture, and an unknown shape is returned unchanged rather than guessed.
- The table switch shows all fetched rows (up to the query limit, at most 10 000 by `QUERY_MAX_ROWS`). The table scrolls inside the widget; no paging is added.
- The first line of `sql` changes for any consumer that parsed the header; none exists here.

## Open questions

- **Polarity on `BarChart`** (designer asked): there is no visual definition (what a favourable or unfavourable bar looks like, in light and dark, and how it is not colour only). Not added; waiting for the designer. Default: none.
- Wording of the reading note in `forAi` and of "All <n> rows" is proposed; the designer or owner may reword.
