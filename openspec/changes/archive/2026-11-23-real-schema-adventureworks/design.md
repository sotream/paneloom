# Design: a real-schema eval tier on AdventureWorks

## Context

The eval harness (`packages/evals`) has three tiers (`eval-harness` "Three schema tiers"). The `simple` tier uses hand-written seeds. The `medium` (`erp`) and `heavy` (`enterprise`) tiers use seeds that `src/generated-seeds.ts` makes deterministically; the SQL is committed under `seeds/`, and the static schemas (`seedSchemas`, `seedCategoryValues`, `seedDistinct`, `seedSignals` in `src/schemas.ts`) come from the same table model.

Execute mode (`--execute`, `PANELOOM_EVAL_DATABASE_URL`) loads each dataset's seed with `loadSeed(url, ds)` into the schema `eval_<ds>`, which carries the comment `paneloom:eval-seed`. It then connects with `adapter.connect({ url, schema: "eval_<ds>" })`. The integration tests run in a container that `scripts/run-integration.mjs` owns. It uses the pinned image of `deploy/compose.yaml` and removes the container on every exit path.

The product introspects one schema per source (`PostgresConfig.schema`, default `public`; `introspect` filters on `n.nspname = $1`). The compiler qualifies every table with that one namespace (`fromClause`), and the session's `search_path` is `pg_catalog`. Relations are foreign keys among the listed tables only.

## Measured facts (2026-11-22)

The facts were measured on the lead's machine with these inputs:

- the pinned files:
  - `install.sql` of `lorint/AdventureWorks-for-Postgres` at `b474991f0df1c4bf55ca4735eb0254ca0709eed2`, sha256 `27f71c99365aa5f44dba5d3b7ca092a654fcf50e6931c4dbe96ba2a13f8b7e0e`;
  - `AdventureWorks-oltp-install-script.zip` of the `adventureworks` release of `microsoft/sql-server-samples`, 17 486 641 bytes, sha256 `58962e94ea386ef7cd3d8a08211bfd42a79d9b81bdd68fd4b6b0051de6c5bd42`, asset updated 2025-11-18;
- the image `postgres:18-alpine@sha256:123b1799…` of `deploy/compose.yaml`;
- the CSVs converted by a JavaScript port of `update_csvs.rb`. It changed the same 15 files that the Ruby script lists.

`install.sql` ran with `psql` inside the container in about 3 seconds and reported no error. It creates:

| Schema | Tables | Views | Materialized views |
| --- | --- | --- | --- |
| `person` | 13 | 1 | 1 |
| `humanresources` | 6 | 6 | 0 |
| `production` | 25 | 2 | 1 |
| `purchasing` | 5 | 2 | 0 |
| `sales` | 19 | 8 | 0 |
| `pe`, `hr`, `pr`, `pu`, `sa` | 0 | 68 shorthand views (`sa.soh`, …) | 0 |

The README says "11 of the 20 views", but this commit builds 21. No relation name occurs in two of the five schemas. The custom domains (`"Name"`, `"Flag"`, `"NameStyle"`, …) are in `public`. The data covers order dates from 2022-05-30 to 2025-06-29: the newer Microsoft data is shifted forward compared with the 2014 original.

After the flattening (decision 2), introspection of `eval_adventureworks` gives:

- 89 relations: 68 tables, 19 views and 2 materialized views;
- 720 columns, `truncated` false;
- 88 of the 90 foreign keys are offered;
- the widest relations have 25 columns (`product`, `salesorderheader`, `vproductmodelcatalogdescription`);
- 8 columns are hidden by the default pattern (`creditcard.cardnumber`, `password.passwordhash`, …).

Sizes of the two prompts:

- `buildPrompt` (`generate`) on the full schema: 23 955 characters; 17 tables included, 72 left out.
- `buildSelectionPrompt` for the 12 case prompts: 15 090 to 15 115 characters, every table listed.
- Step 2 on the scripted selections: 12 875 to 24 159 characters. The chat case and the ambiguous case drop 2 and 4 neighbours to the budget.

## Decisions

### 1. A fourth tier, `real`, with one dataset

The dataset is `adventureworks`, its tier `real`, and its cases are prefixed `aw-`. `tierOf("adventureworks")` is `"real"`, and `summary.byTier` gains `real` with the fields of `medium` and `heavy`. The tiers stay ordered by how they are built, not by size: AdventureWorks has 89 relations, between `medium` and `heavy`. A separate tier keeps its numbers apart from the synthetic ones, and that comparison is the point of the change.

### 2. Several schemas: the loader flattens them, and the product is unchanged

Options considered:

1. **One source per schema.** Each schema becomes its own source. Cross-schema foreign keys disappear: an order line in `sales` and its product in `production` could not be joined. That rules out the multi-hop cases, which are the main reason for this change. Rejected.
2. **A schema of views over the five schemas.** It tests views, but a view has no foreign keys (`relations` lists real tables only), so no join would be possible either. It also hides the real table structure, which is what we want to measure. Rejected as the main form.
3. **Make the product read several schemas.** That needs `schemas: [...]` in the source configuration, qualified names in the schema, the prompt, the validator and the compiler, cross-schema relations, and grants. It is a product feature that no user has asked for yet. Out of scope; recorded as a follow-up.
4. **The loader moves every table and view of the five schemas into one schema**, with `ALTER TABLE|VIEW|MATERIALIZED VIEW … SET SCHEMA eval_adventureworks`. Chosen. A move keeps the object's identity:
   - foreign keys, indexes and view definitions refer to it by oid, so all 90 foreign keys and 21 views survive;
   - the names are unique across the five schemas, so nothing is renamed, and the names the model sees are AdventureWorks' own names (`salesorderheader`, `productsubcategory`, `vemployeedepartment`);
   - the 68 shorthand views of the port (`pe`, `hr`, `pr`, `pu`, `sa`) are dropped before the move: they duplicate every table under a cryptic name and are not part of AdventureWorks;
   - the domains stay in `public`, where the port puts them. Introspection reads their base types, as for any domain.

What is lost is the schema prefix as a hint (`sales.store` against `person.address`). The flattened source is what an admin would get today by following `docs/data-sources.md`, which says to use one schema per source. The eval measures the product as it is.

What this tells the owner plainly: **the product cannot read AdventureWorks as it ships, as one source**, because its foreign keys cross schemas. The smallest way that works today is the one this loader uses: an admin puts the tables, or views over them, into one schema. A schema of views has no foreign keys, so it gets no joins. If that turns out to matter for real users, the product change is option 3.

### 3. The loader

`packages/evals/scripts/adventureworks.mjs` is a Node script that uses the standard library and the `pg` dependency already present. Usage:

- `node scripts/adventureworks.mjs -- <command> [args…]` runs a command with `PANELOOM_EVAL_DATABASE_URL` set to the loaded database;
- `pnpm --filter @paneloom/evals test:aw` is that, with the AdventureWorks vitest config.

Steps:

1. **Pins.** One constant holds the two pins: name, URL, byte size and sha256. The lorint URL names the commit (`raw.githubusercontent.com/lorint/AdventureWorks-for-Postgres/<commit>/install.sql`); the Microsoft URL is the release asset.
2. **Cache.** The files are kept in `PANELOOM_AW_CACHE`, by default `${XDG_CACHE_HOME:-~/.cache}/paneloom/adventureworks/`, under their sha256. They are never kept in the repository, and `.gitignore` is not needed because the cache is outside the repository.
   - A missing file is downloaded with `fetch` to a temporary name, with redirects followed and a size cap of 32 MB, and renamed only when its sha256 matches.
   - A cached file is hashed again on every run.
   - A mismatch is the error `download_changed`, which names the file, the expected hash and the received hash. The loader then stops and does not re-pin.
3. **Unpacking and conversion.** The loader reads the zip in memory (stored and deflate entries through `zlib.inflateRawSync`; anything else, such as zip64 or encryption, is an error). It writes the CSVs to a new temporary directory, converts them with `scripts/aw-csv.mjs`, and removes the directory at exit.
   - `scripts/aw-csv.mjs` is a port of `update_csvs.rb`: a pure `convertCsv(text): string | null` (`null` when the file needs no change) that keeps the MIT notice of Polangeles LTD.
   - `// ponytail: no zip64; the pinned zip is 17 MB, add zip64 if a pin ever needs it.`
   - The downloaded files are data. No downloaded script is run on the host; `install.sql` runs only inside the container, through `psql`.
4. **Container.**
   - The container start, readiness and removal of `run-integration.mjs` move into `scripts/pg-container.mjs`, and both scripts use it. It runs the pinned image of `deploy/compose.yaml`, published on `127.0.0.1` only, with a random password, `--rm`, and a name `pa-evals-aw-<hex>`. Only that container is removed, on a normal end, on failure and on `SIGINT`, `SIGTERM` or `SIGHUP`. No volume is created.
   - The loader creates the database `paneloom_aw`, copies `install.sql` and the converted CSVs into the container (`docker cp`), and runs `docker exec -w /aw <name> psql -U postgres -d paneloom_aw -v ON_ERROR_STOP=1 -q -f install.sql`. `install.sql` needs `uuid-ossp` and `tablefunc` and a superuser, which the throwaway container has.
5. **Flattening, in one transaction, as the superuser:**
   - drop the five shorthand schemas;
   - create `eval_adventureworks` with the comment `paneloom:eval-seed`;
   - move every table, view and materialized view of the five schemas;
   - check the counts: 68 tables, 19 views, 2 materialized views, 90 foreign keys in the schema. Any other number is the error `unexpected_shape`, which gives the counts;
   - `ANALYZE`.
6. **Roles.** The loader creates a login role `aw_reader` with a random password, `USAGE` on `eval_adventureworks` and `SELECT` on its tables and views, and no other right. `PANELOOM_EVAL_DATABASE_URL` is that role's URL. The views run with their owner's rights (the default), so the reader needs no grant on anything else.
7. **Run.** The child command runs with `PANELOOM_EVAL_DATABASE_URL`. The loader exits with the child's code after the container is removed. The URL and the password are never printed.

The loader is opt-in. `test:integration`, the unit tests and the offline run do not download anything.

### 4. `loadSeed` for this dataset only checks

`loadSeed(url, "adventureworks")` does not load anything; the loader has done that. It connects and checks two things:

- `eval_adventureworks` exists with the marker comment; otherwise it fails with `seed_not_loaded`, "Load AdventureWorks first: node scripts/adventureworks.mjs -- …";
- it holds 89 relations; otherwise it fails with `unexpected_shape`.

It needs no write right, so execute mode runs with `aw_reader`, and the `sandbox_is_internal_store` check stays as for every dataset. `dropSeed(url, "adventureworks")` behaves as for every dataset, and the loader never needs it because the container goes away.

### 5. The static schema and its pinned check

- **The file.** `seeds/adventureworks.schema.json` is `{ pins, schema }`:
  - `pins` holds the two pins of the loader;
  - `schema` is `adapter.introspect(conn, { relations: true, values: true, distinct: true, signals: true })` with the default redaction, read as `aw_reader`. `namespace` is set to `adventureworks`, as the other static schemas use the dataset name, and the category values are sorted.

  `pnpm --filter @paneloom/evals gen:adventureworks` writes it through the loader, and the file is committed (about 140 KB). It holds no row: only names, types and relations, plus the category values, distinct counts and data checks that the product would send to a model. These come from fictitious MIT-licensed sample data.
- **Static exports.** `seedSchemas.adventureworks`, `seedCategoryValues`, `seedDistinct` and `seedSignals` come from the file, keyed `table.column` like `shop`, `erp` and `enterprise`. `schemaForCase` therefore works unchanged, the offline run needs no database, and `checkTables` knows the table names.
- **The pinned check** (`test/adventureworks.aw.test.ts`, run by `test:aw`):
  - the loader's pins equal `pins` of the file;
  - a fresh introspection, normalised the same way, deep-equals `schema`;
  - the facts of "Measured facts": 68, 19 and 2 relations by kind, 88 relations, `buildPrompt` on the full static schema with `tablesOmitted` above 0, and `buildSelectionPrompt` for every case with no `omittedTables` and `ceil(chars / 3) + 256` at most 8192.

  A new pin, a change of the introspection, or the fix of the personal-data pattern therefore fails the check until the file is written again, deliberately.
- **Offline.** An offline unit test checks the parts that need no database: the counts from the file, "does not fit", and "the catalog fits".
- **What the pinned check keeps exact.** Distinct counts and row counts come from exact reads within the introspection's caps. The implementer confirms that by loading twice and comparing (task 2.4). A value that depends on `ANALYZE` sampling, if any, is compared after rounding by the rule the integration test of `erp` already uses, or left out of the comparison with a comment that says why.
- **Statistics target (owner, 2026-11-23).** The loader runs `ANALYZE` with `default_statistics_target = 10000`: the default samples 30 000 rows, so the distinct counts of `salesorderheader`, `salesorderdetail` and `transactionhistory` differed between loads, while the highest target samples every row of every table here, so the counts are exact and the pinned check stays a plain deep-equal.

### 6. The cases

There are 12 cases, the minimum set that covers each structure the brief names:

- one per structure;
- one case that the depth limit blocks, so that the limit's effect on a real schema is measured rather than assumed;
- a smoke case that costs one cheap call pair.

The expected numbers come from SQL on the loaded data. The lead ran each scripted query through `validateDashboard`, `compile` and `execute` against the loaded database, and the numbers in the spec are that output.

- **Truth for result checks.** Where a correct answer can take two paths, the check is an `any_of` whose numbers are the same on both paths, or whose alternatives list each set of numbers. The paths of this kind are a view or tables, `subtotal` or `totaldue`, and whether a null group is filtered out. Two more were added after review (2026-11-23): `vemployeedepartmenthistory` with `enddate` `is_null` for headcount (the same 16 departments), and for product line a filter `listprice` `gt` 0 that keeps the null group, whose average is then 146.40384615384616 (the 278 products priced 0 all have no product line).
- **The shapes of real data.**
  - `char(2)` columns come back padded (`"M "`), so the expected values of `aw-avg-list-price-by-product-line` carry the padding.
  - Timestamps are `timestamp without time zone` and come back as `…T00:00:00.000Z`, as the other seeds do.
- **The ambiguous case (corrected 2026-11-23).** `aw-orders-by-status-ambiguous` first offered work orders, but `workorder` has no `status`; only `salesorderheader` and `purchaseorderheader` have one, and the prompt says not to ask when the schema can answer. The case now passes a question with 2 to 4 options, or a dashboard on one of the two `status` columns whose assumption names which orders it read. The guard "Case names exist in the schema" keeps a check from asserting a table or column that the schema does not have.
- **The smoke case.** `aw-order-count-smoke` runs ×1 on Haiku before anything else is billed. It is an ordinary case: there is no new case field, because the lead names it with `--case`.

### 7. The billed measurement

It is run by the lead only, after the owner approves this change; `tasks.md` 6 has the runs, the estimate and the stop rule. The estimate scales the measured tokens of `docs/eval-runs/table-selection/rerun`:

| Catalog | Input per run |
| --- | --- |
| `erp`, about 10 700 characters | about 5 600 tokens |
| `enterprise`, 20 000 characters | about 10 000 tokens |

The AdventureWorks catalog is 15 100 characters, and step 2 is up to 24 159. That gives about 7 500 input tokens per run, about 700 output tokens on Haiku and about 370 on Sonnet and Opus, and about 4 000 cache-read tokens.

## What the real schema shows (found while measuring)

These facts are recorded for the owner. Only the first is acted on, as its own bug-fix pull request; the others are measured by the cases or stay out of scope.

1. **The personal-data pattern misses concatenated names.** `productreview.reviewername` gets category values with person names, because `reviewer` matches only as a whole word and the `…name` prefixes do not include it. The same gap would send real names on a customer database. Open question 1.
2. **Names without separators weaken the fallback filter.** The filter splits names at `_`, case changes and digits. `salesorderheader` is one token, so a request word matches only as its prefix:
   - "Top 5 product subcategories by units sold" gives the filter the eight `product*` tables but neither `productsubcategory` nor `salesorderdetail`;
   - "sales" matches every `sales*` table.

   Selection by the model is unaffected. The filter is the fallback, so a selection failure on such a schema degrades more than on our seeds. Out of scope, and measured indirectly: a case whose selection falls back shows up in `selection.via` of the report.
3. **The depth limit blocks a natural request.** Units by product category needs four joins from the order line, because the order line's foreign key is a composite key to `specialofferproduct`. The validator answers `join_limit` ("at most 3 steps"). `aw-units-by-category-too-deep` measures what the models do: ask, fail, or answer by subcategory and say so. There is also a trap, `workorder.orderqty`, which joins to category in three steps but counts manufacturing, not sales.
4. **Padded `char(n)` values.** The category values of `product.productline` are `S`, `T`, `M`, `R`, because introspection reads them as text. A grouped result returns `S `, `T `, `M `, `R `. A filter `eq "S"` still matches, because `bpchar` ignores trailing spaces, but a label shows the padding. Recorded, not changed.
5. **Data checks reach only the first 40 tables** (`SIGNAL_MAX_TABLES`, name order). `salesorderheader` and the other sales tables come after position 40, so they get no data checks. That is the existing cap working as specified, seen on a real schema.
6. **Odd column names in the views.** There are dotted and capitalised names (`vjobcandidateemployment."Emp.FunctionCategory"`, `vstorewithdemographics."AnnualSales"`) and names that are numbers (`vsalespersonsalesbyfiscalyears."2012"`). No case depends on them. The pinned check records that introspection lists them, and a later case can test them.
7. **Types the product reads as `other`:** `xml` (10 columns), `bytea`, `money` (in two views) and `time`.

## Risks

- **Microsoft replaces the asset again.** It was replaced once, on 2025-11-18. The sha256 pin turns that into a clear `download_changed` error rather than silently different numbers. The fix is a re-pin, which the owner approves, followed by `gen:adventureworks` and a check of the case numbers.
- **GitHub is unreachable.** `test:aw` and the billed run need the files once. After that the cache serves them, and the cache is hashed on every run.
- **The port's commit disappears.** The cached file still works. A new pin goes through the same approval.
- **A long-running load.** The load takes about 3 seconds plus the copy into the container. The loader has a 5-minute limit and removes the container when the limit is hit.
