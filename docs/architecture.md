# How Paneloom works

A person says what they want to see. The model describes a dashboard as JSON. The backend checks that description and runs the queries against the person's database. The frontend draws the charts from the rows that come back. This page shows the parts, the two main flows with real examples, and what each part gets to see. The details are in the documents it links to.

## The short answer

- **The backend returns structured data, not finished charts.** For each widget it returns `rows`, `columns` (alias, dimension or measure, type) and a few facts: the SQL that ran, the data's date bounds, whether the last bucket is partial, how many values are missing.
- **The frontend draws the charts.** It uses the React components of the design system (`LineChart`, `BarChart`, `KpiCard`, `DataTable`), which draw SVG themselves. There is no chart library: the design system depends only on React and Lucide icons (`packages/design-system/package.json`).
- **The model returns a description, never data and never SQL.** The description lists the widgets, their props and layout and, for each widget, a query in a structured form (`QuerySpec`). The backend compiles the SQL from it.

## The parts

```mermaid
flowchart LR
  U([Person]) --> FE["Frontend<br/>React in the browser<br/>draws the widgets"]
  FE -- "HTTPS /api/v1<br/>token or session" --> BE["Backend<br/>Node, Fastify"]
  BE -- "schema + request<br/>(+ category values, + samples<br/>only if turned on)" --> M["Model provider<br/>Ollama (default)<br/>Anthropic or OpenAI-compatible"]
  M -- "JSON description" --> BE
  BE -- "SQL with parameters<br/>read-only" --> SRC[("Data source<br/>your PostgreSQL")]
  SRC -- "rows" --> BE
  BE -- "dashboards, versions,<br/>encrypted source URLs,<br/>messages, audit log" --> ST[("Internal store<br/>PostgreSQL")]
  BE -- "CSV loaded by upload" --> SB[("Sandbox database<br/>schema csv_id")]
```

- **Frontend.** Screens, the dashboard canvas, the Ask AI panel and the filters. It gets rows and turns them into a chart, a table or a KPI card. It talks to `/api/v1` only ([ui.md](ui.md)).
- **Backend.** The only part that holds the source URLs and the model key. It validates everything the model returns, compiles the SQL and runs it read-only ([data-sources.md](data-sources.md)).
- **Model provider.** Ollama by default (`MODEL_PROVIDER=ollama`), or `anthropic`, or `openai-compatible`. A provider that is not local is refused unless `MODEL_ALLOW_REMOTE=true` ([model.md](model.md)).
- **Data source.** Your PostgreSQL, or an uploaded CSV. The CSV is loaded into a schema `csv_<id>` of a separate sandbox database (`SANDBOX_WRITER_URL` loads it, `SANDBOX_READER_URL` reads it) and is then read like any other source. The sandbox is never the internal store.
- **Internal store.** The backend's own PostgreSQL (`DATABASE_URL`): sources with their URLs encrypted, dashboards and their versions, the conversation of each dashboard, settings, API tokens and the audit log.

## A chat turn

When a person writes in Ask AI, the frontend sends one message. The model answers with exactly one of four outcomes: `changes` (widgets added or replaced), `clarify` (a question with 2 or 3 options), `message` (words) or `propose_remove` (ids of widgets; nothing is removed).

```mermaid
sequenceDiagram
  autonumber
  participant FE as Frontend
  participant BE as Backend
  participant SRC as Data source
  participant M as Model
  participant ST as Internal store
  FE->>BE: POST /dashboards/ID/chat<br/>message, baseVersion, widgetId (optional)
  BE->>ST: version check (409 if baseVersion is old), budget check, last 12 messages
  BE->>SRC: read the schema (tables, columns, types, optional values)
  BE->>M: schema, last 12 messages, widgets of the dashboard, the request
  M-->>BE: JSON: changes, clarify, message or propose_remove
  BE->>BE: validate against the catalog and the schema<br/>one repair call if invalid<br/>put pinned fields back
  BE->>ST: new version, two messages, audit entry
  BE-->>FE: outcome, version, dashboard, changes, trace
  FE->>BE: POST /widgets/ID/run for each new widget
```

- The model sees the last 12 messages of the conversation, the widgets of the dashboard (only the selected one in full when one is selected) and the schema.
- The answer is validated against the catalog and the source schema. If it is invalid, the backend makes **one** repair call with the issues. If it is still invalid, the answer is `200 { status: "failed" }` and **nothing is stored**; the panel offers to send the message again.
- A `changes` outcome stores a new dashboard version (reason `edit`) and the two messages in one transaction, so Undo is a revert to the version before. The version is checked again when it is stored; a conflict is `409 version_changed` and nothing changes.
- A turn counts as a model call for `RATE_LIMIT_MODEL` and `MODEL_TOKEN_BUDGET` and writes one audit entry of kind `chat`. It needs the `editor` role.
- The model never gets a result row. The full rules are in [api.md](api.md) (the chat route) and [model.md](model.md).

### What the model returns

One widget of a description. It is not a picture and not SQL: it names a component of the catalog, its props, a place on the 12-column grid and what to compute. This is a `BarChart` from the `crm` eval case `crm-funnel-by-stage` (`packages/evals/scripted/crm-funnel-by-stage.json`); it validates with `validateDashboard`.

```json
{
  "id": "funnel",
  "component": "BarChart",
  "props": { "title": "Leads per stage", "summable": true },
  "query": {
    "source": "crm",
    "table": "leads",
    "measures": [{ "agg": "count", "alias": "n" }],
    "dimensions": [{ "field": "stage", "alias": "stage" }],
    "filters": [],
    "orderBy": [],
    "limit": 20
  },
  "layout": { "col": 0, "row": 0, "w": 6, "h": 4 },
  "confidence": 0.9
}
```

The `query` is a `QuerySpec`, not SQL. The backend checks every field: the component must be in the catalog, the table and columns must exist in the schema and the layout must fit the grid ([catalog.md](catalog.md)). A widget that fails is dropped on its own when the rest of the dashboard is valid.

## A widget run

The frontend asks for each widget on its own, at most **4 at a time** (`MAX_RUNS` in `packages/frontend/src/canvas/runs.ts`). The chosen dashboard filters go in the body.

```mermaid
sequenceDiagram
  autonumber
  participant FE as Frontend
  participant BE as Backend
  participant SRC as Data source
  FE->>BE: POST /dashboards/ID/widgets/WID/run<br/>filters (optional)
  BE->>BE: take the stored QuerySpec, add the filters that apply
  BE->>BE: compile to SQL: names checked against the schema<br/>values only as $1, $2
  BE->>SRC: SELECT in a read-only transaction<br/>timeout, row limit
  SRC-->>BE: rows
  BE->>SRC: at most 2 extra single-row aggregates<br/>date bounds, missing values and similar
  BE-->>FE: columns, rows, sql, params, displaySql, facts
  FE->>FE: BarChart, LineChart, KpiCard or DataTable<br/>draws SVG from rows
```

- Any role can run a widget (`viewer` and up). The run takes one unit of `SOURCE_QUERY_BUDGET` (off by default) and writes one audit entry of kind `run` with the SQL and parameters.
- One query is limited by `QUERY_TIMEOUT` (15 seconds by default) and `QUERY_MAX_ROWS` (10 000 rows by default). A timeout is `504 query_timeout`. Before it runs, the query is planned (`EXPLAIN`, never `ANALYZE`, same session) and refused with `422 query_too_expensive` when the estimate is over `QUERY_MAX_COST` or `QUERY_MAX_ESTIMATED_ROWS`.
- The facts (`dataBounds`, `partialBuckets`, `missing`, `repeats`, `nonPositive`, `comparison`) come from **at most two extra single-row aggregate queries** that run after the main one, in the same source call, within the time left of the timeout (`notCounted`, for a widget with filters nobody asked for, takes two more). A failed extra leaves its fields out and does not fail the run. They are counts and column names, never values, and only for the screen.

### What the backend returns

The response for the widget above, as `POST /api/v1/dashboards/{id}/widgets/funnel/run` returns it. The SQL, the `params`, the `columns` and the `displaySql` are the real output of the compiler (`createPostgresAdapter().compile` and `displaySql` of `@paneloom/data`) for that `QuerySpec` and a `leads` table in schema `public`. The rows are the counts of the `crm` eval seed (`packages/evals/seeds/crm.sql`), 200 leads; `durationMs` is an example. With no `orderBy`, the row order is not defined.

```json
{
  "widgetId": "funnel",
  "columns": [
    { "alias": "stage", "kind": "dimension", "type": "text" },
    { "alias": "n", "kind": "measure", "type": "number" }
  ],
  "rows": [
    { "stage": "new", "n": 60 },
    { "stage": "contacted", "n": 50 },
    { "stage": "qualified", "n": 40 },
    { "stage": "proposal", "n": 25 },
    { "stage": "won", "n": 15 },
    { "stage": "lost", "n": 10 }
  ],
  "rowCount": 6,
  "truncated": false,
  "durationMs": 4,
  "sql": "SELECT \"stage\" AS \"stage\", count(*) AS \"n\" FROM \"public\".\"leads\" GROUP BY 1 LIMIT $1",
  "displaySql": "SELECT\n  \"stage\" AS \"stage\",\n  count(*) AS \"n\"\nFROM \"public\".\"leads\"\nGROUP BY 1\nLIMIT $1",
  "params": [20],
  "currency": null
}
```

The extra facts appear only when they apply, so a plain count by category carries none of them. A dashboard filter adds `dashboardFilters`; a date column adds `dataBounds` and `partialBuckets`. Every field is in [api.md](api.md). From this response the frontend draws the chart and the notes under it, such as "Last month is partial".

## What goes where

| What | Model | Browser | Data source | Internal store |
| --- | --- | --- | --- | --- |
| Table and column names and types | Yes, always, except hidden columns: their names and types are not sent, and a model answer that names one is refused as an unknown column; a stored query that reads one is refused at the run (`column_hidden`) | Yes | It is the source | Not stored; read again for each call |
| The person's request text | Yes | Yes | No | Yes: the conversation, the version and the audit log |
| Category values (a text column with at most 20 distinct values of at most 64 characters) | Yes, by default; an admin turns it off ("Send category values"). Never from hidden, sensitive-looking, personal, free-text or people columns | No | They are read from it | No |
| Sample values (up to 5 per column) | Only when "include samples" is on in Settings; never from hidden or sensitive-looking columns | No | They are read from it | No |
| Result rows | Never | Yes | They come from it | No: not stored, not in the audit log |
| The SQL that ran and its parameters | No | Yes (Query tab) | Yes | The audit log |
| The model's answer | It is the answer | The widgets in it, after validation | Never executed | The dashboard version; the audit log does not hold it |
| The source connection URL | Never | Never (only typed in once) | It is the address | Encrypted with `SECRET_KEY` (`v2.<key id>…`; `rekey` moves it to a new key), never returned by the API |

[security.md](security.md) has the full wording. Two more rules: the audit log holds request text and SQL, never sample values, rows or model output; and text from the model or from your data is shown as text, never as HTML.

## Why it is built this way

- **Read-only by construction.** The query language has no write form, `execute` runs only SQL that the compiler produced, the SQL text is checked, every session and every query is read-only, and a read-only database role is the last layer. There is no write path to your data in the code ([data-sources.md](data-sources.md), spec section 6).
- **The model never writes SQL.** It can only describe a query inside `QuerySpec`, and the backend checks every name against the schema, so an invented column or a write does not reach the database. Values are bound as parameters.
- **The catalog is the contract.** Nothing renders that is not in the catalog (`KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`). The designer, the renderer and the model share one description, and a stored dashboard is validated against it ([catalog.md](catalog.md)).
- **Charts are drawn by the app's own components.** The same rows can be shown as a chart or as a table ("Show as table"), and every state (loading, empty, error, partial data) and the accessibility of a chart are in the design system's hands, not a library's ([design-system.md](design-system.md), [ui.md](ui.md)).
- **Every change is a version.** A dashboard is stored as versions, so a change from the chat can be undone with a revert.
- **The design comes from the designer.** The look is a translation of her Figma file, and every value comes from the token variables ([design-system.md](design-system.md)).
- **Spec first.** `docs/spec.md` is the source of truth and a change of behaviour starts with an approved OpenSpec change ([CONTRIBUTING.md](../CONTRIBUTING.md)).

## The main routes

All routes are under `/api/v1`. [api.md](api.md) lists every route, field, role and error.

| Route | What it does |
| --- | --- |
| `POST /sources`, `POST /sources/csv` | Connect a PostgreSQL database or upload a CSV (admin) |
| `PUT /sources/{id}/csv`, `POST /sources/{id}/csv/preview` | Replace the file of a CSV source, or compare a file with it first (admin) |
| `POST /dashboards/{id}/chat` | One turn of the conversation: the model changes the dashboard, asks or answers (editor) |
| `POST /dashboards/{id}/widgets/{widgetId}/run` | Run a widget's query with the chosen filters and return rows (viewer) |
| `GET /dashboards` | The dashboards with a layout for thumbnails and no data |
| `POST /dashboards/{id}/revert` | Store an earlier version as a new one (Undo) |
| `POST /dashboards/{id}/widgets/{widgetId}/copy` | The text for "Copy for AI": query, SQL and schema, no data |
| `GET /settings`, `PUT /settings` | What may be sent to the model |
| `GET /runs` | The audit log (admin) |

## Verified against

- Run limit: `packages/frontend/src/canvas/runs.ts` (`MAX_RUNS = 4`).
- Chat history of 12 messages and the single repair: `packages/model/src/prompt.ts` (`historyTurns: 12`), `packages/model/src/flow.ts` ("one call, and at most one repair call"), `packages/model/src/chat.ts`.
- Chat route order, budget, audit, version handling: `packages/backend/src/api/chat.ts`.
- Run route, extras and the response fields: `packages/backend/src/api/dashboards.ts`, `packages/backend/src/api/run-extras.ts`, `docs/api.md`.
- Compiled SQL: `packages/data/src/compile.ts`, `packages/data/src/display-sql.ts`.
- The widget: `packages/evals/scripted/crm-funnel-by-stage.json`, `packages/evals/seeds/crm.sql`; the validator `validateDashboard` in `packages/catalog/src/validate.ts`.
- Providers and variables: `docs/model.md`, `docs/configuration.md`.
- What the model sees, roles, audit log, secrets: `docs/security.md`.
- The sandbox and read-only layers: `docs/data-sources.md`.
- No chart library: `packages/design-system/package.json`.
