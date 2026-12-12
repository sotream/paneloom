# Paneloom: technical spec

Name: Paneloom (chosen 2026-10-27; npm, PyPI and the GitHub handle were free, domains not registered yet). Status: built and maintained through the OpenSpec flow (section 9 has the state); each change is approved by the owner before it is implemented.
Source: the designer brief of 2026-10-25 and the designer chat of the same day. The repository is private for now and opens later if the result is strong.
Goal (owner, 2026-10-27): a complete open-source project that others can integrate and run in production, not a demo. Section 11 turns that into requirements.

## 1. What it is

A self-hosted app. The user connects Postgres, MySQL or MariaDB, or uploads a CSV, describes a dashboard in words, and an AI model assembles it from a fixed catalog of design-system components. The model never draws UI: it emits a structured dashboard description that a validator checks against the catalog before anything reaches the canvas.

The wedge against "yet another BI": a dashboard built by conversation in minutes, every number explainable down to its query, and a look that is guaranteed to match the design system.

## 2. Principles that decide trade-offs

1. The component catalog is the contract between designer, renderer and model. Nothing renders that is not in it.
2. Read-only toward the data source, enforced in more than one place (section 6).
3. Every number is traceable to a query the user can read.
4. A bad model answer never reaches the screen: validate, repair once, then show a per-widget error.
5. Conversation edits one widget, not the whole dashboard.
6. Works with a weak local model (Ollama) by keeping the catalog small and the output schema strict.

## 3. Architecture (proposal, to confirm)

- Monorepo, `docker compose up` runs everything. Packages: `catalog` (schemas and tokens, shared), `data` (adapters, `QuerySpec` compiler, CSV loader, conformance suite), `model` (providers, prompts, generation flow), `design-system` (React components), `backend`, `frontend`, `evals`, `storybook`.
- Backend: Node + TypeScript, Fastify (same family as the owner's other projects). Internal store: PostgreSQL (decision D6, settled) for projects, dashboards, conversation and run history. It is a separate database from any user data source, with its own role.
- Frontend: React + Vite SPA, plain CSS on the `design-system` components (no CSS framework), tokens from the designer's Figma Variables exported as CSS custom properties.
- CSV: parsed and loaded into a dedicated sandbox schema of a separate PostgreSQL database (not the internal store), then queried through the same Postgres adapter as any other source. This removes a second engine from the stack. The user never gets a writable connection to anything.
- Model provider: an interface with Ollama as the default and first provider; `openai-compatible` (any server that speaks `/chat/completions`) and `anthropic` are also built and chosen with `MODEL_PROVIDER`. A remote provider needs an explicit opt-in (`MODEL_ALLOW_REMOTE`) that states what leaves the machine (`packages/model/src/registry.ts`, `docs/model.md`).
- Dashboards live as versioned JSON in the internal store, so undo/redo and "revert the last AI change" are plain version operations. Moving or resizing a widget by hand saves the layout into the current version; every other change adds a new version.

Decision D1 (default, changes only on the owner's word): CSV goes into Postgres. DuckDB is the alternative if large CSV analytics turn out slow.

### 3.1 Data sources as a strategy

Data sources are a strategy pattern: the core never speaks a database dialect. Each source type is an adapter behind one interface, selected by the connection's `type`.

```
interface DataSourceAdapter {
  type: string                       // "postgres", "mysql" (also MariaDB), later "clickhouse", ...
  capabilities: Capabilities         // date bucketing, ilike, percentile, window functions, ...
  connect(config): Connection        // always opened read-only (section 6)
  introspect(conn): Schema           // tables, columns, types, sample values (redactable)
  compile(spec: QuerySpec, schema, options?): Compiled // QuerySpec -> dialect SQL + params, rejects what the dialect lacks
  execute(conn, compiled, limits): Rows  // timeout, row cap, cancel
}
```

Rules: the catalog and the validator depend only on `Schema` and `Capabilities`, never on a dialect; the model is told the capabilities of the active source; adapters are registered through a plugin point so third parties can add one. Every adapter must pass a shared conformance suite (read-only enforcement, timeout, row cap, injection cases, type mapping) before it is accepted. Two adapters ship, both in the registry that `createAdapterRegistry()` returns: Postgres and MySQL (which also serves MariaDB); the CSV sandbox is read through the Postgres adapter.

## 4. Catalog and the dashboard description

Catalog entry = component name, typed props (zod), allowed variants, min and max grid size, data requirements (for example "one numeric measure, optional time dimension"), and a short plain-language usage note that is also fed to the model.

MVP components: `KpiCard`, `LineChart`, `BarChart`, `DataTable`, `Filter`.

The design-system package also holds two primitives that are not catalog entries, because the model never emits them: `Button` (with `IconButton` and `ShowQuery`) for the app's controls, and `WidgetShell`, the frame the renderer puts around every widget (seven states and a selected state). They come first in group 5. `KpiCard` brings its parts `Delta`, `Sparkline` and `ThresholdMeter`.

Dashboard description (sketch):

```
Dashboard { version, title, widgets: Widget[] }
Widget    { id, component, props, query: QuerySpec, layout: {col, row, w, h}, confidence }
QuerySpec { source, table, joins[]?, measures[], dimensions[], filters[], orderBy[], limit }
Join      { table, as?, via? }   // at most 4, only along foreign keys found in the schema
```

A measure, dimension or filter may name a joined table (`table`, the join's `as` or `table`); without it the field is on the base table. The backend resolves the join path from the schema's foreign keys and never takes one from the model; a query it cannot join along a key is refused.

Open decision D2 (the most important one): should the model emit raw SQL or a structured `QuerySpec` that the backend compiles to SQL?
Recommendation: `QuerySpec`. It makes read-only enforcement structural (the model cannot express a write), validation exact, and the "explain this number" view reliable. For analysts, show the compiled SQL read-only, and add an advanced raw-SQL mode later behind a single-SELECT parser check. Cost: less expressive queries in the MVP.

Layout rules (owned by the designer, enforced by the validator): 12 columns, row unit 72 px, gutter 16, widget padding 20 (from the draft tokens); widgets sit in rows of one to four that fill the 12 columns and share one height, with minimum sizes per component (and minimum widths in px, below which a row is drawn in two or more lines), allowed pairings.

## 5. Generation flow

1. Schema pass: tables, columns, types, a small number of sample values per column (redactable; see section 6).
2. Plan: the model returns a dashboard description, one widget per query.
3. Validate: zod against the catalog, layout rules, QuerySpec against the real schema (columns exist, types fit the component).
4. One repair retry with the validation error; after that the widget is shown in the error state while the rest renders.
5. Execute queries read-only with timeout and row limit; stream widgets to the canvas as they finish.
6. Point edit: the model receives the one widget plus the instruction and returns a replacement for that widget only.
7. Ambiguity: the model may return a clarifying question with 2-4 answer options instead of a dashboard.
8. Table selection (only when the full schema does not fit the prompt budget): a first small call gets a catalog of names (table, column names, keys) and the request, and the model picks at most 8 tables; the usual prompt then runs on those tables. If the answer is unusable or times out, a plain word-score filter chooses the tables. For a large database, views over the main business questions are preferred, so the schema the role can read is short and selection is not needed. A schema that fits is not affected (`openspec/specs/table-selection`, `docs/model.md`).

## 6. Security and trust

- Database credentials: the UI asks for a read-only role and explains how to create one; the connection runs with `default_transaction_read_only = on`, a statement timeout and a row cap regardless of what the role allows. Credentials are stored encrypted at rest with a key from the environment.
- MySQL and MariaDB sources use the same five layers with their own forms of layers 3 to 5: every query runs in `START TRANSACTION READ ONLY` on a session set to `SET SESSION TRANSACTION READ ONLY` and always ends in `ROLLBACK`, with `multipleStatements` off, a session statement timeout and a row cap; the compiled SQL passes the MySQL form of the single-SELECT check; and at connect the account's grants (and its active roles') are read with `SHOW GRANTS` and a source whose account can change data is refused. A read-only transaction on MySQL does not stop `SELECT ... INTO OUTFILE`, `GET_LOCK`, user variables or writes to temporary tables; the SQL check and the account check do (`openspec/specs/mysql-read-only`, `packages/data/src/mysql/connection.ts`, `grants.ts`).
- No writes are expressible: `QuerySpec` has no write forms; compiled SQL is checked to be a single SELECT as a second layer.
- What leaves the database for a model is limited to: sample values (off by default), the distinct values of category columns (on by default), and row counts and data checks (counts and yes or no only, never a value; on by default). Each has its own switch in Settings → Data & privacy. Nothing else from the database is sent, with one exception, the owner's decision of 2026-11-16 ("AI synonyms: one exception to the personal-data list, `city`, only when category values are on and the column passes the distinct-count cap; name, email, phone, address, zip, lat/lon/geo, people and free text stay blocked; generate, edit and chat unchanged"): the values of a text column named `city` go to the model in a request of their own (prompt `synonyms@1`; no table or column name, no request text, no row count), only when category values are on, only when the column has at most 20 distinct values after grouping by case, spaces and Unicode form, none longer than 64 characters, never from a hidden column, and only to suggest that two spellings name the same place; a person confirms every merge. This follows the category-values switch (no switch of its own), and the generate, edit and chat prompts never hold a city value. Local Ollama is the default; a remote provider needs an explicit switch, and Settings (the Data & privacy tab) shows where each category of data is processed. A "schema only, no sample values" mode is available.
- CSV upload: size limit, encoding and delimiter detection, no formulas executed, stored locally.
- Model output is untrusted input: validated, never rendered as HTML, never used to build a query string.
- Docker: non-root, read-only filesystem, dropped capabilities, same hardening as the owner's other projects.
- Self-host auth: a single-user token or password in the first version (open decision D3).
- Access per resource: the role is the ceiling. Each dashboard and source is open or restricted, and grants to a user, a group or a token can only narrow what the role allows; a restricted resource the caller cannot see answers exactly like one that does not exist.

## 7. States to implement (from the brief)

Assembling progressively, ambiguous request, failed widget, empty or partial data, slow query with cancel, large data (truncation and "show more"), low confidence, responsive (tablet, phone), first run. Each is a catalog-level state with a designer-owned mock, so the model and the renderer share one vocabulary. The first three (ready, loading, error) are exported by the catalog package; see docs/catalog.md#widget-states.

## 8. Quality: how we know the numbers are right

- `evals` package: a fixed set of natural-language requests with expected `QuerySpec`s on seeded datasets; run against several models; report pass rate. This answers the "model quality" risk with data.
- Seed datasets (messy on purpose: gaps, outliers, duplicates). From the designer chat, preferred cases: CRM metrics (leads, funnels) and infrastructure metrics (CPU, memory, disk, cluster); product analytics and ads are candidates later.
- Golden tests for the renderer: each component in each state, light and dark.

## 9. Task groups (implementation starts only on the owner's go)

1. Monorepo skeleton, the production Dockerfile and deploy examples (section 12), internal-store migrations, CI (lint, typecheck, tests, audit, Trivy, hadolint, kubeconform), tokens package fed by an exported token file.
2. Catalog schemas and dashboard description, validator, layout rules, unit tests.
3. Data layer: `DataSourceAdapter` interface with its conformance suite, Postgres adapter (read-only), CSV loader into the sandbox schema, schema introspection, `QuerySpec` compiler, read-only enforcement tests.
4. Model layer: provider interface, Ollama client, prompts, repair retry, clarification flow, eval harness and seed datasets.
5. Design-system package: `Button` and `WidgetShell` first, then the five catalog components and their states, Storybook, token wiring (each after the designer's Figma component exists).
6. App: connect source, data overview, chat plus canvas, widget editing with query view, settings.
7. Hardening and docs: threat model, README, `docker compose up` smoke test, open-source readiness checklist.

Groups 1 to 4 do not depend on the designer's finished components. Group 5 does.

### Progress (updated 2026-11-19)

Groups 1 to 4 were done in the first build session (pause agreed by the owner after group 4). Since then groups 6 and 7 were built, the token pipeline was finished, and group 5 followed the designer's deliveries, round by round (round 7, her export of 2026-11-16, is the latest: motion tokens, reduced motion, widget animations, the navigation and pages, deleting a source with its dashboards, and the assistant chat panel). From 2026-11-17 the work moved to the security audit, the sources, export and cost control, a second database engine, joins along foreign keys, alerts and reports, and access per dashboard and per source (row 8). What is left is in the table: what only the owner can do, what waits for the designer, and the roadmap in "Where to start next session".

| Group | State | Where |
| --- | --- | --- |
| 1 Skeleton, image, deploy, CI | done, merged | PR #2; changes `add-skeleton-and-container`, `finish-skeleton-and-container` |
| 2 Catalog and validator | done, merged | PR #7; change `add-catalog-and-validator` |
| 3 Data layer | done, merged | PRs #8 (spec), #9; change `add-data-layer`, package `packages/data` |
| 4 Model layer and evals | done, merged | PRs #11 (spec), #12; change `add-model-layer`, packages `packages/model`, `packages/evals` |
| 5 Design-system package | done for everything the designer has delivered so far; in progress where she has not. Done: the token export (both themes, built into the frontend; the 2026-11-15 colour export added `border-control` and `surface-scrim`; the 2026-11-16 export added `status-error-hover` and the `motion` collection, and the converter accepts `cubicBezier`; reduced motion is honoured), `Button` (with the `danger` variant), `IconButton`, `ShowQuery`, `CopyButton`, `WidgetShell` with its seven states (a cancelled widget is its centred `empty` state), `KpiCard` with `Delta`, `Sparkline` and `ThresholdMeter`, `LineChart`, `BarChart`, `DataTable` (with the chart tables), `DataNote`, `Tooltip`, `Tabs`, `InspectorPanel`, `SegmentedControl`, `ChoiceSource`, the filter components (`FilterTrigger`, `FilterSelect`, `FilterMultiSelect`, `FilterOption`, `FilterBar`), the date range filter and the filter value order, the chat components (`ChatPanel`, `ChatLog`, `ChatMessage`, `ChatTurn`, `ChatSummary`, `ChatOptions`, `ScopeChip`, `MessageBox`), the self-hosted fonts. Storybook (`packages/storybook`) shows every exported component in light and dark, with the introduction and the approved credit, and an accessibility check (axe-core, WCAG 2.2 AA, every story in both themes) runs in CI. Waiting for the designer: the wording of the note under a cut filter list, her bug list on the latest `main`, and her own navigation, card and chat-panel components (the frontend's own, drawn with the tokens, still stand in for them). The 2026-11-17 delivery added `Dialog` (five types) and `Notice` (four tones) to the design system (#225), and the animated logo (#224) | PRs #2 to #7 (token pipeline), #9, #11 to #13, #28, #30, #38, #39, then #138 to #177 (line chart, tables, charts, filters, Storybook credit, accessibility CI, colour export), #191 to #196 and #198, #220, #225 and #227 (round 7: motion export and reduced motion #195, widget animations #196, `usePresence` fallback #198); changes `add-token-export-sources`, `add-composite-tokens`, `add-dimension-export`, `add-design-system-foundations`, `change-focus-ring-offset`, `add-kpi-card`, `add-tooltip-and-polish`, `add-self-hosted-fonts`, `swap-frontend-to-design-system`, `add-accessible-shell-parts`, `polish-frontend-messages-and-buttons`, `line-chart-redesign`, `chart-table-one-mode`, `design-system-a11y-ci`, `filter-components`, `designer-round-3` to `designer-round-5`, `motion-tokens`, `widget-animations`, `dialog-notice`, `animated-logo` |
| 6 App | done. Backend (6a) with access control, limits, dashboard filters run on the server and a source currency; frontend (6b) with every widget state, now drawn with the design-system components for the widgets, the shell, the inspector and the filters (the interim theme file is gone). Round 7 added the navigation and pages (top bar, routes, Settings tabs, dashboard cards, the dashboard header menu, the widget icon order, page transitions; #199), deleting a source with its dashboards (backend #197; the dialog, the danger button, the source-row menu and the dialog exit fade #200), and the assistant chat panel that replaces Build and Refine (backend and model with prompt `chat@4` #201, frontend #202; follow-ups #203 no Undo in an empty History, #204 test hardening). The `chat@4` eval run (Haiku, 74 cases x 5) passed 94.0% (348/370), all 11 chat cases 5 of 5, no blocking drop on the 63 older cases (4 tolerated one-run drops); it is committed under `docs/eval-runs/chat-panel/`. Every dialog and notice of the frontend now uses the design-system `Dialog` and `Notice` (#244); the form components came with round 7 (#209 to #211) | PR #15 (6a), #17 (6b), #24, #25, then #110 to #177, #197, #199 to #204; changes `add-app-backend`, `add-app-frontend`, `add-access-control`, `add-limits-and-metrics`, `server-side-dashboard-filters`, `source-currency`, `filter-distinct-values`, `filter-values-limit`, `app-navigation`, `source-delete-cascade`, `chat-panel`, `form-components`, `dialog-notice` |
| 7 Hardening and docs | done except what needs the owner and the designer: publication (the licence is Apache-2.0; the credit wording and the copyright line are approved and in README, `AUTHORS`, `docs/README.md`, `NOTICE` and the Storybook introduction; the README shows a dashboard in light and dark; repository visibility, branch protection and the threat-model review are the owner's, see `docs/release-checklist.md`) | PR #19, #41 to #45, #162, #163, #169; changes `add-hardening-and-docs`, `add-release-hardening`, `design-system-a11y-ci` |
| 8 After the build (2026-11-17 to 2026-11-19) | done and merged, apart from what waits for the designer: the sharing screens (their API, `effectiveLevel` on grants and the role in `GET /people`, is merged: `share-effective-level`, #463 to #465), her menu icons and Version history pull requests, the Tabs row, the narrow job layouts and the app shell follow-ups. Security audit hardening: a token cannot mint a token with a higher role or a later expiry (#228, #242 for a bearer JWT), tokens default to 90 days (#217, #219), hidden columns never reach the model and cannot be queried (#230), Host check, no placeholder secrets and a Compose file that requires its secrets (#231), CSV upload bounded in memory and time (#232), read-only role check at connect, run deadline, Ollama over TLS, budget that fails closed (#233), authz and limits (#234), a startup warning for token mode at a public address (#235). Connect PostgreSQL with structured fields, Test connection, a derived key, `verify-full` TLS by default and a CA certificate (spec #222 and #229; #245, #247, #256). Replace the file of a CSV source (spec #221; #243, #248). Query cost guard: `EXPLAIN` before a run refuses an over-threshold query (spec #249; #255). Export a widget's data to CSV and Excel (spec #251; #258, #263; the export follows the displayed order #266). MySQL and MariaDB adapter with read-only enforcement (spec #254; the compiler takes a dialect, Postgres output unchanged #265; the shared introspection rules and the adapter registry #273; the adapter with its read-only layers #274; connect, Test and TLS for MySQL and MariaDB sources, backend #293; the `auth_unsupported` sentences and focus #310; CI services and the support page, groups 4 and 5, #345; abort fixes #357, #360; the Connect form in the app with its browser tests #458 and #462, and the closing run #467; left: the "MySQL or MariaDB" item of the Add source menu, which waits for the menu icons). Joins along foreign keys, with `CREATE VIEW` and `CREATE INDEX` hints (spec #271; `QuerySpec` joins, `resolveJoins` and the validator #277; `describeQuery` #285; the compiler and the SQL check #292; relations introspection for Postgres and MySQL/MariaDB and the join conformance checks #305; the backend wiring #318; three joins bugs and the corrections #311, #316; index hints and `CREATE INDEX`/`CREATE VIEW` suggestions for Postgres, backend #330; the MySQL/MariaDB hints #336; "Make this query cheaper" in the Query tab #392; done and archived #397). Alerts and scheduled reports by SMTP email and a signed, SSRF-safe webhook (spec #272; `executeWidget` takes an `ExecuteCaller` #278; the scheduler core, the pure parts #276; the outbound safety libraries #280; the foundation: migration, config, audit kinds, roles, the Actor job and the pinned nodemailer #287; the SMTP sender #295; the scheduler lease, runner and metrics #307; alerts, reports and the outbox delivery worker #313; the jobs API #323; the documents, operations, deploy and corrections #331: the backend is done and merged. The UI, `alerts-ui` (spec #445): the read-only API delta #447 and its tests #446, the design-system components #448 and the screens #450 with their tester pairs #449 and #451, the designer's texts and decisions (`alerts-ui-corrections` #455), and hidden columns for an admin only (`settings-redact-role` #456, #460); left: the narrow layouts, the count badge on the Alerts nav item and the report dialog opened with its dashboard prefilled, which wait for the designer). The app shell against the designer's Figma (spec #298; measures and icons #308; the components `NavItem`, `AppNav`, `PageHeader`, `EmptyState`, `LayoutThumbnail`, `DashboardCard`, `SourceCard` #317; `AppNav` and `PageHeader` on the screens #324; the Ask AI panel's drawn states #329; the Dashboards page #328 and the Sources page #337 with their browser tests #340; `dashboardCount` per source #341; left: the designer's answers to the code versus Figma list, 9.3). Access per dashboard and per source (`per-resource-access` and five corrections; the backend and the frontend's checks by level #383 to #417, #423; the Share control, the source access section and the restricted mark wait for the designer, 3.3 to 3.5). Release images: the multi-arch, signed and attested release workflow and the deploy guide #382 (5.6 can be checked only at the first release). The second round of her build review (decided items #297, `review-fixes-2`). Security audit L6 (repair prompt cost) and L12 (paged lists, version cap) #301. Test infrastructure: `scan-secrets` made faster and the smtp-send timeouts robust #315, load flakes and the app-shell built-files strings #322. The designer's text round (delete and revoke dialogs, token expiry options #283), the static P in the header and the new favicon (#286), and the quick wins of her build review (#291), with focus and selection in ink (#284) and the token export of 2026-11-18 (#296). Tester workflow: a separate black-box tester agent writes tests from the specs while implementers write the features; a bug the tester finds is committed as `it.fails("BUG: ...")` and the test is turned on by the fix (#250, #253, #257, #259 to #261, #264, #267, #275, #288, #306, #309, #312, #314, #319, #321, #325, #326). CI runs only by hand while Actions billing is off (#252) | PRs #217 to #467; changes `token-expiry-default`, `token-minting-limits`, `token-minting-limits-jwt`, `hidden-columns-never-reach-the-model`, `host-and-secret-hardening`, `csv-upload-bounds`, `security-small-batch`, `authz-and-limits-hardening`, `token-mode-warning`, `source-role-warnings`, `connect-postgres-structured`, `connect-postgres-tls-hardening`, `replace-csv-source`, `query-cost-guard`, `widget-data-export`, `export-display-order`, `designer-text-round`, `static-logo-favicon`, `review-fixes-1`, `mysql-adapter`, `mysql-adapter-corrections`, `fk-joins`, `alerts-and-reports`, `alerts-and-reports-corrections`, `alerts-and-reports-corrections-2`, `fk-joins-corrections` to `fk-joins-corrections-3`, `app-shell`, `app-shell-corrections`, `app-shell-corrections-2`, `review-fixes-2`, `review-fixes-3`, `security-l6-l12`, `per-resource-access`, `release-images`, `alerts-ui`, `alerts-ui-corrections`, `settings-redact-role`, `designer-review-5`, `designer-texts-2026-11-19`, `sources-api-corrections`, `share-effective-level` |

The `tasks.md` files of the changes of groups 6 and 7 still show open boxes although the work is merged; the merged code and its CI are the record. The changes that are merged and done are archived under `openspec/changes/archive/` (on 2026-11-18: `query-cost-guard`, `widget-data-export`, `export-display-order`, `static-logo-favicon`, `designer-text-round`, `review-fixes-1`, `review-fixes-2`, `security-l6-l12`, `alerts-and-reports` and its three corrections, `alerts-and-reports-corrections-4`, `fk-joins` with `fk-joins-corrections-2` to `-5`, `designer-review-4b`, and `prompt-filter-mixed-metrics-superseded`, with the unimplemented `prompt-filter-mixed-metrics` removed; the record is `docs/eval-runs/prompt-filter-mixed-metrics.md`; on 2026-11-19: `app-shell-corrections`; on 2026-11-20: `mysql-adapter` with `mysql-adapter-corrections` and `-2`, `fk-joins-corrections` (only its `mysql-adapter` and `sources-api` deltas applied; its `query-details` delta was applied in #397 and its `schema-introspection` delta is stated in this document), `sources-api-corrections`, `designer-review-4` and `settings-redact-role`); a change is archived only when every box of its `tasks.md` is ticked, and a corrections change only after its parent, since its whole-requirement deltas replace text the parent adds or modifies. Active for their open boxes: `app-shell` (9.3), `replace-csv-source` (4.3), `per-resource-access` (3.3 to 3.5), `review-fixes-3` (4.1 to 4.3, 8.1), `release-images` (5.6), `alerts-ui` (6.7 to 6.9), `alerts-ui-corrections` (4.1 to 4.3), `designer-review-5` (2.3 and the tester's group 4), `menu-button-icons` and `tabs-row-indicator`. Done but waiting for their parent's archive: `app-shell-corrections-2`, `replace-csv-source-corrections`, `per-resource-access-corrections` to `-5`, `review-fixes-3-corrections`, and `spec-text-corrections` (it modifies requirements of `replace-csv-source` and `mysql-adapter`).

Acceptance tests: until PRs #26 to #34 the acceptance suite (1192 black-box tests written from the specs) was kept in a separate private repository, `sotream/paneloom-acceptance`. Its tests are now part of this repository: about two thirds were already proven by the product's own tests, and the rest were moved as ordinary tests into `packages/*/test` and `scripts/` (the spec-built injection corpus in `packages/data/test/spec-corpus.ts`, the `check-ecs.sh` mutations in `packages/backend/test/scripts.test.ts`, the image and Compose checks in `scripts/check-image.sh`, `scripts/smoke-image.sh`, `scripts/test-smoke-image.sh` and `scripts/smoke-compose.sh`). They run in the CI jobs `check`, `integration`, `data`, `evals`, `image` and `compose`. The separate repository is no longer needed.

Where to start next session:
1. Pull `main`; run `pnpm check` (no Docker or PostgreSQL), and with PostgreSQL 16+ and Docker `TEST_DATABASE_URL=... pnpm test:integration`, `pnpm --filter @paneloom/data test:integration` and `pnpm --filter @paneloom/evals test:integration`; the image and Compose scripts are in `scripts/` (see `CONTRIBUTING.md` and `deploy/README.md`). The accessibility check of the design system is `pnpm --filter @paneloom/storybook a11y` (set `A11Y_BROWSER` to a Chromium path).
2. Group 5: the designer's next batch (her bug list on the latest `main`, and her navigation, card and chat-panel components) arrives as a new export or Figma frames; a colour or token change comes as a whole export that replaces `packages/catalog/tokens/export/` in one pull request (see its README), never edited by hand.
3. Per group, the same loop: the agent session writes the OpenSpec change, the owner approves and merges it, the agent implements, CI runs, the owner merges. Commits and pull requests carry no AI attribution.
4. Then give the frontend's navigation, cards and chat panel the designer's components, as she draws them. The dirty data scope waits for the designer too.
5. The alerts and reports UI is merged (`alerts-ui`, #446 to #451, with `alerts-ui-corrections`); the designer checks it in the built app and changes come as deltas. Left for her: 6.7 to 6.9 (narrow layouts, the Alerts nav count badge, "Email report…" with the dashboard prefilled).
6. Waiting for the designer: her `menu-button-icons` code pull request (`review-fixes-3` 4.1, then the "MySQL or MariaDB" menu item 4.2 and 4.3) and her Version history pull request (8.1), the Tabs row of `tabs-row-indicator` (spec #412, not built), the sharing screens (`per-resource-access` 3.3 to 3.5) and her answers on the app shell (`app-shell` 9.3). Also open: the hand check of `replace-csv-source` 4.3 (keyboard and VoiceOver) and `release-images` 5.6 (only at the first release).
7. The roadmap after that: BigQuery and Snowflake, and share links. Features are written by the implementers; a separate black-box tester agent writes the tests from the specs (a found bug is an `it.fails("BUG: ...")` test).

Decisions taken during the build: image size limit is 350 MB of `docker image inspect` size (raised from 250 MB by the owner on 2026-11-21 for the Node 26 base on Debian 13; the exported filesystem is about 215 MB); `min` and `max` accept number, date and timestamp; new packages `@paneloom/data`, `@paneloom/model` (eight workspace packages); integration tests run through a wrapper that owns and removes its container; CI jobs `check`, `integration`, `audit`, `image`, `manifests`, `data`, `evals`.

Still open for the owner: repository visibility, domains. The runtime moved to Node 26 LTS (owner, 2026-11-20).

## 10. Open decisions

- D1 CSV engine (default: Postgres sandbox schema, see 3.1). D2 `QuerySpec` vs raw SQL. D3 self-host auth (settled in section 11).
- D4 Licence: Apache-2.0, chosen by the owner on 2026-11-07 (`LICENSE`). The copyright line is in `NOTICE`: "Copyright 2026 Andrii Prisniak and dokiart", agreed by the designer in writing on 2026-11-07. The name is settled: Paneloom. Still to do: register domains, claim the npm scope and GitHub handle when the repository is created.
- D5 Token naming: decided by the designer on 2026-11-04. Names use dashes in Figma as well, aliases read `{color.surface-canvas}` and the CSS variable is `--color-surface-canvas`, so the Figma name and the CSS name are the same. The export is DTCG JSON, one file per collection and mode (`color.light`, `color.dark`, `data.light`, `data.dark`, `dimension`). The component name `DataTable` is agreed too.

## 11. Open source and production readiness

The project is built to be opened and to be used by others in production. That raises the bar on everything above.

Integration surface
- Two ways to use it: the standalone app, and embedding. Embedding means a versioned React package (`design-system` plus a `<DashboardCanvas>` that takes a dashboard description) and a documented HTTP API (OpenAPI) for connections, generation, dashboards and runs.
- The catalog and the dashboard description are public, versioned schemas (JSON Schema generated from zod). Breaking changes bump the major version and ship with a migration for stored dashboards.
- Extension points that are stable on purpose: model providers, data connectors, and extra catalog components. Everything else is internal.

Production requirements
- Real authentication: OIDC or SSO and API tokens, not only the single-user token (resolves D3: the single-user token stays as the zero-config default, OIDC is first-class). Roles for who may connect sources and who may only view.
- Configuration entirely through environment variables with a documented reference and fail-fast validation at start; secrets via file or env, never baked into images.
- Internal store (PostgreSQL) migrations, backup and restore guidance. The app is stateless, so any number of replicas can run behind a load balancer.
- Observability: structured logs, health and readiness endpoints, metrics, tracing hooks; query and model-call audit log (who asked what, which SQL ran).
- Limits and cost control: per-user rate limits, per-source query budgets, model token budgets.
- No telemetry by default; any opt-in telemetry is documented.
- Upgrade path: semantic versioning, a changelog, published signed container images with an SBOM, a documented support policy.
- Accessibility (WCAG 2.2 AA) and light/dark are release criteria for the design system, checked in CI.
- Documentation: install, configuration, security model, threat model, upgrade guide, embedding guide, writing a custom component or provider.

Open-source hygiene
- Licence chosen before the first public commit (D4): Apache-2.0, done. SECURITY.md with private reporting, CONTRIBUTING, code of conduct, issue and PR templates, Dependabot, pinned CI actions, secret scanning, Trivy and dependency audit in CI, as in the owner's other public repos.
- Fonts and assets self-hosted, only freely licensed assets; the Figma-derived tokens and components are published with the designer's consent (D4).

Designer credit
- The README carries a clearly visible credit section for the designer, Nina: she designed the design system and the Figma file, with a short description of her work and the contact details she chooses to publish, plus a link to the Figma file if she makes it public. Her contacts are not stored in this spec; the README gets them from her directly and she approves the wording before the repository opens.
- The same credit appears in the docs site footer, the Storybook intro and the `AUTHORS` file. The equal-authorship proposal from the brief stays as agreed.

Settled: D6, the internal store is PostgreSQL (the owner, 2026-10-27). Additional open decisions: D7 docs site tooling, D8 one image serving API and SPA (default) vs separate images.

Release checklist before opening the repository: licence, designer credit approved, threat model reviewed, secrets history scan, README with a screenshot or GIF, `docker compose up` verified from a fresh clone, security policy link working, branch protection on.

## 12. Container and deployment

The image must run unchanged on Kubernetes, ECS (Fargate and EC2), Nomad, Cloud Run, plain Docker and Compose. That sets the following requirements; group 1 delivers them first, so every later group is built and tested inside the real image.

Dockerfile
- Multi-stage build: dependency stage, build stage, and a minimal runtime stage on a distroless Node image, non-root numeric user (65532), no shell and no package manager in the runtime image. Base images pinned by digest and kept current by Dependabot.
- Compatible with `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities: drop [ALL]` and the Kubernetes `restricted` Pod Security Standard. The only writable path is `/tmp` (an `emptyDir` or tmpfs).
- Layer caching with BuildKit cache mounts, a strict `.dockerignore`, reproducible builds from a lockfile (`pnpm install --frozen-lockfile`), production dependencies only in the runtime image.
- Multi-arch: `linux/amd64` and `linux/arm64` (Graviton). OCI labels (`org.opencontainers.image.*`), version build arg, SBOM and provenance attestations, keyless cosign signature, Trivy and hadolint gates in CI. Limit 350 MB (uncompressed, docker inspect, see the decision in section 9; about 55 MB compressed).
- Exec-form `CMD` so Node is PID 1 and receives SIGTERM; explicit `STOPSIGNAL SIGTERM`; compatible with `init: true` and ECS `initProcessEnabled`.
- Non-privileged port (8080), `EXPOSE`, no `localhost` assumptions.

Runtime contract
- Twelve-factor configuration from environment variables; every secret also accepted as `NAME_FILE` (a path), which fits Kubernetes Secret mounts and ECS secrets. Validation at start, fail fast with a clear message.
- Endpoints: `/livez`, `/readyz` (checks the internal store, and reports degraded but ready when only a user data source is down) and `/startupz`. Kubernetes probes use HTTP. ECS and plain Docker have no HTTP probe, so the binary also exposes `paneloom healthcheck` (exit code 0 or 1) for `HEALTHCHECK` and the ECS container health check, with no curl in the image.
- Graceful shutdown: on SIGTERM stop accepting connections, let in-flight requests and generation runs finish within `SHUTDOWN_TIMEOUT`, cancel running source queries, then exit 0.
- Logs as JSON on stdout, metrics on a separate port or path, trace headers propagated; no log files.
- Stateless: all state is in the internal PostgreSQL, so horizontal scaling and rolling updates are safe. Long generations are resumable from the stored run.
- Migrations are a separate command (`paneloom migrate`) meant to run as a Kubernetes Job or init container, or an ECS one-off task, never racing between replicas. `AUTO_MIGRATE=true` exists only for the Compose quick start.
- Proxy awareness: trusted-proxy settings, `X-Forwarded-*`, base path support, CORS allowlist.

Shipped under `deploy/` and verified in CI
- `compose.yaml` for the quick start (app, internal Postgres, optional Ollama, sample source), hardened the same way as the production image.
- Kubernetes manifests with kustomize: Deployment (restricted security context, resource requests and limits, topology spread), Service, Ingress, HPA, PodDisruptionBudget, NetworkPolicy (egress only to the internal store, allowed sources and the model endpoint), migration Job, ConfigMap and Secret examples. A Helm chart can follow after the first release.
- ECS: a Fargate task definition and service example (JSON), with secrets from Secrets Manager, the container health check, and an exec-based migration task.
- CI checks: `hadolint`, `docker build` for both architectures, a smoke test that runs the image with `--read-only --cap-drop=ALL --user 65532` and calls the health endpoints, `kubeconform` and `kube-linter` on the manifests, Trivy on the image.

## 13. How it is built: the agent factory

Paneloom is built with the owner's `dark-factory-lab`, an unattended builder and reviewer loop with human gates. It is the second real product built that way, after `shortlink-lab`, so the process is part of what the project demonstrates.

Flow per task group (section 9):
1. An OpenSpec change is written for the group, with requirements and scenarios. The owner reads it and approves (`factory approve-spec`). Nothing is built from an unapproved change.
2. The builder agent implements it; the factory runs the mechanical gates (branch, author, no attribution trailers, invisible characters, forbidden files, diff scope, the check command).
3. Acceptance tests written from the spec only are run. For groups 1 to 4 they were kept in a separate private repository (`paneloom-acceptance`) that the builder never saw, only counts and group names of failures; that repository was merged into this one in PRs #26 to #34, and later groups add their acceptance tests here, in `packages/*/test` and `scripts/`.
4. A reviewer agent reads the cumulative diff. Up to 5 rounds and 12 USD per run, then stop.
5. The factory opens a pull request and stops. The owner reads and merges. The factory never merges by default.

Rules for the factory runs
- Group 1 (skeleton and container) goes first and is the template for the rest, including the Dockerfile and deploy checks from section 12.
- The acceptance tests for each group cover behaviour and security cases that matter here: a write attempt through every adapter must fail, `QuerySpec` injection cases, schema validation of model output, graceful shutdown, readiness behaviour.
- Group 5 (design system) depends on the designer's Figma components and tokens; it runs only after she delivers them, and agents implement against the exported tokens and component specs.
- Model output evals (section 8) are a separate harness, not a factory gate, because they depend on the model being measured.
- Honest limit: the builder and reviewer are one model family and can share blind spots; the owner's reading of each spec and each pull request is the real control.
