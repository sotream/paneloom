## Why

Table selection (`table-selection`, archived 2026-11-22) and the prompt rules after it were measured on synthetic schemas only: `erp` (45 tables) and `enterprise` (200 tables and 6 views), both built by our own generator. A generator shares our assumptions: `snake_case` names, one schema, foreign keys that go where we expect, no odd types. Nothing shows yet that selection and step 2 work on a schema that someone else designed.

AdventureWorks is Microsoft's sample OLTP database of a bicycle maker. Its PostgreSQL port by Lorin Thwaits (github.com/lorint/AdventureWorks-for-Postgres) is a real schema in five schemas (`sales`, `production`, `purchasing`, `humanresources`, `person`), with 68 tables, 19 views, 2 materialized views, 90 foreign keys and 31 465 sales orders. On 2026-11-22 the owner approved downloading it from GitHub for tests only, into a throwaway PostgreSQL in Docker.

Measured on 2026-11-22. Both pinned files were downloaded, the data was loaded into the pinned `postgres:18-alpine` image, and it was introspected with the product's adapter (`relations`, `values`, `distinct`, `signals`, default redaction):

- 89 relations in all (68 tables, 21 views), 720 columns and 88 relations offered to the model. The two foreign keys that are left out have a hidden key column (`creditcardid`).
- `buildPrompt` on the full schema: 23 955 characters, 17 tables included and 72 left out. The schema does not fit the 24 500 budget, so selection runs for every case.
- `buildSelectionPrompt`: 15 090 to 15 115 characters, so about 5 040 estimated tokens. All 89 tables are listed, with no `omittedTables`. The catalog fits the 20 000 budget and `num_ctx` 8192.

The measurement also found things that a synthetic seed cannot show. They are listed in `design.md` ("What the real schema shows"). Two of them have consequences now:

- The product reads one schema per source. AdventureWorks cannot be one source as it ships, because its foreign keys cross schemas (an order line points to a product in `production`).
- Product category is four joins away from an order line (`salesorderdetail` → `specialofferproduct` → `product` → `productsubcategory` → `productcategory`, because the order line's foreign key is a composite key to `specialofferproduct`). The depth limit is 3.

## What Changes

- **A fourth tier, `real`, with one dataset, `adventureworks`.** It is not generated: a loader downloads it at test time.
- **The loader** (`packages/evals/scripts/adventureworks.mjs`):
  - It downloads two files, each pinned by URL and sha256: Lorin Thwaits' `install.sql` at commit `b474991f`, and Microsoft's `AdventureWorks-oltp-install-script.zip`, the CSV data. They go to a cache outside the repository, and a file that does not match its pin is refused.
  - It converts the CSVs with a JavaScript port of the port's `update_csvs.rb`. The port uses the standard library only and keeps the MIT notice.
  - It starts the pinned PostgreSQL image on `127.0.0.1` and runs `install.sql` with `psql` inside the container.
  - It then moves the 68 tables and 21 views into one schema, `eval_adventureworks`, with `ALTER … SET SCHEMA`, which keeps every foreign key and view. It drops the port's 68 shorthand views and gives a read-only role access.
  - It runs a command against that database, then removes the container on every exit path.
- **No change to the product.** The source sees one schema, as every source does today. Moving the relations into one schema is the loader's job; the names are unique across the five schemas, so nothing is renamed. Reading several schemas in one source is recorded as a follow-up, not built here.
- **A static schema from introspection, with a pinned check.**
  - `seeds/adventureworks.schema.json` holds the introspection result (names, kinds, types, relations, category values, distinct counts, data checks) and the two pins. A script writes it from the loaded database, and the file is committed.
  - Offline cases read it through `seedSchemas` and the other static exports.
  - An opt-in integration suite (`test:aw`) loads the data, introspects it again and compares the result with the file. The same suite checks the facts above and the expected numbers of every case.
- **12 cases** (`aw-*`). They cover:
  - a deep table, and a one-hop join;
  - a three-hop join over a composite key, and the four-hop request that the depth limit blocks;
  - a view that answers the request, and the widest table;
  - an ambiguous request: a question, or one reading stated in an assumption; and an unanswerable one;
  - a chat turn, a filtered time series, two more joins, and a cheap smoke case for Haiku.
  
  Every case has an offline scripted answer: the selection answer first, then the dashboard or chat answer. The expected numbers come from SQL on the loaded data and were checked through the product's validator, compiler and executor.
- **A billed measurement for the lead only**: the 12 cases × 5 runs on Haiku, Sonnet and Opus with `--execute`, after one smoke run on Haiku. It shares the owner's cap with the prompt-diet change: 35 USD in all, stopping at 32 USD. The estimate is about 3.5 USD (`tasks.md` 6.1).

## Licence and what is committed

- **The port** (`install.sql`, `update_csvs.rb`) is MIT, "Copyright (c) 2020 Polangeles LTD". It bundles no data and no licence for the data. It tells the user to download the CSVs from Microsoft.
- **The data** is the release asset `adventureworks/AdventureWorks-oltp-install-script.zip` of `microsoft/sql-server-samples`:
  - The repository's `license.txt` is MIT ("Microsoft SQL Server Sample Code, Copyright (c) Microsoft Corporation").
  - The zip itself holds no licence file. Its `instawdb.sql` header says "Copyright (C) Microsoft Corporation. All rights reserved … intended only as a supplement to Microsoft Development Tools".
  - The asset was replaced once already (updated 2025-11-18).

Decision: **the data is not committed.** The repository-level MIT text probably allows it, but four reasons stand against it:

- the files themselves carry an "All rights reserved" header and no licence of their own;
- the data is 91 MB unpacked and 17 MB zipped, in a repository that will go public;
- it holds fictitious but realistic personal rows (names, e-mail addresses, phone numbers, password hashes, card numbers), which secret scanners and our own personal-data rules would flag;
- a download pinned by sha256 gives the same bytes every time.

The repository gets only these files:

- the loader and its CSV port, with the MIT notice of Polangeles LTD;
- the static schema file: names, types and relations, plus the category values that the product itself would send to a model;
- the cases and the scripted answers.

The data has no committed copy, so a sha256 mismatch fails loudly, and only the owner decides about a new pin.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `eval-harness`:
  - "Three schema tiers" (MODIFIED: the `real` tier, the dataset `adventureworks`, and `byTier.real`);
  - "The AdventureWorks dataset" (ADDED: the loader, the pins, the flattening, `loadSeed` for this dataset, the static schema and its pinned check);
  - "Cases on a real schema" (ADDED: the 12 cases and their scripted answers);
  - "Case names exist in the schema" (ADDED, after the billed run found `aw-orders-by-status-ambiguous` offering work orders, which have no `status`: every table, column and relation a case or scripted answer names exists in the dataset's static schema, with `"absent": true` for a check that names a missing name on purpose).

No product capability changes. `docs/model.md` "Running the evals" gains how to run the tier.

Archive order: this change modifies only `eval-harness`. If the prompt-diet change modifies "Three schema tiers" too, the second change to be archived rebases its MODIFIED text on the first.

## Out of scope

- Reading several schemas in one source (`schemas: [...]`, qualified names, cross-schema relations). It is a candidate for its own change if real users need it; `docs/data-sources.md` already recommends a schema of views.
- Raising the join depth limit of 3.
- Changing the fallback filter for concatenated names such as `salesorderheader`.
- The gap in the personal-data name pattern (`productreview.reviewername`). It is a bug against the existing spec text and goes as its own fix pull request (see `design.md`).
- Committing the data, and running the tier in CI on every pull request.

## Open questions for the owner

1. **The personal-data gap.** The category values of `productreview.reviewername` hold names ("John Smith", "Laura Norman"), because the pattern lists `reviewer` only as a whole word and `(…)name` only with `first`, `last`, `user` and similar. On a real customer database the same gap sends real names to the model. *Recommendation: a separate bug-fix pull request now, which adds `reviewer` to the `…name` prefixes and adds a test. A wider rule, any name that ends in `name`, would also hide `productname` and the like; decide it on evidence.* Until it lands, the static file records what the product sends today, and the fix updates the file.
2. **Where `test:aw` runs.** It downloads 17 MB (once, then from the cache) and needs Docker. *Recommendation: locally and in the release checklist, not on every pull request; optionally a weekly job on `main`.* A CI run would need network access to GitHub's release storage.
3. **The order of the billed runs.** *Recommendation:*
   - run the Haiku smoke case first, then the Haiku run of all 12 cases;
   - run Sonnet and Opus unless the Haiku run shows a loader or harness failure, which gets fixed first;
   - do not gate them on a Haiku pass rate, because the point is to measure the real schema.
