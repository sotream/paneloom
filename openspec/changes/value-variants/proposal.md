## Why

A CSV `orders_dirty_cities.csv` writes the city "Kyiv" as `Kyiv`, `kyiv`, `KYIV`, `"Kyiv "` (a trailing space), `Kiev` and `Київ`. A dashboard that groups by city shows 13 groups where the data has 4 cities. Nothing in the app tells a person that several of those groups are one value written differently.

The designer and the owner agreed a plan in five parts (December 2026). This change is part 1: find such groups, in code, and keep what was found where the app can read it later. Nothing is shown and nothing is merged yet.

## What Changes

- **Detection** (`value-variants`, ADDED "Value variants"). For text columns of PostgreSQL, MySQL/MariaDB and CSV sources, the distinct raw values that have the same normalized key are grouped. The key is the value in Unicode NFKC, every kind of white space collapsed to one space and trimmed, then lower-cased with `toLowerCase()`. A group has at least two distinct raw values. It keeps the raw values exactly as stored, the row count of each, and a suggested name (the raw value with the most rows). `Kiev` and `Київ` are not detected: their keys differ.
- **Bounds** (same requirement). The same style of limits as the category values and the data checks: a read-only query per column in the introspection transaction, 2 seconds per statement, 10 seconds in all, at most 40 tables and 20 text columns per table, at most 100 001 rows and 1 000 distinct values per column, at most 50 groups per column and 20 values per group, with `more` flags. Hidden columns are never read.
- **Where it is kept and read** (`value-variants`, ADDED "Variants are cached and read through the schema route"). In the existing per-source cache of the data checks, same time to live, same key, same invalidation, including `PUT /api/v1/sources/:id/csv` (Replace file). Read with `GET /api/v1/sources/:id/schema?variants=1` as `columns[].variants`, for an `editor` or an `admin`.
- **Never sent to the model** (`value-variants`, ADDED "Variants never reach the model"). No prompt, `SchemaInput`, `generate`, `edit` or `chat` change. No eval run.
- **Scoping of two sentences of `quality-signals`** (MODIFIED "Data checks in introspection", "The data checks are cached per source"). They said that no value is read and that the cache never holds a value. That stays true of the data checks; the variants are a separate field and a separate part of the cache.

## Non-goals (later parts of the plan)

- Part 2: a person confirms merges, stored in the settings of the source and applied by the query compiler as a `CASE` over the exact raw values, with an entry in Activity.
- Part 3: a person marks values as "the same" by hand.
- Part 4: AI synonyms for the `city` column only (the model sees the city values; the owner's PERSONAL decision of 2026-11-16 allows only that).
- Part 5: rules written by a person.
- No screen and no text in this change. The designer is drawing the screens.

## Capabilities

### New Capabilities

- `value-variants`: detection, bounds, cache, API field, and the guarantee that the model receives nothing.

### Modified Capabilities

- `quality-signals`: two sentences scoped so that they stay true next to the variants.

## Impact

- `packages/data` (`introspect-shared.ts` constants and the `variants` option, the PostgreSQL and MySQL introspection, the `SchemaColumn.variants` type), `packages/backend/src/api/signals-cache.ts` and `sources.ts` (the schema route), tests, `docs/` (the schema route), `CHANGELOG.md`.
- No change to `packages/model`, the prompts, `packages/frontend`, the store or any migration.
