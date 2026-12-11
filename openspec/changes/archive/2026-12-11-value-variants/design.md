## Context

- `category-values` reads the distinct values of short text columns (at most 20 values of at most 64 characters) and sends them to the model. `quality-signals` reads counts and booleans only, caches them per source for 5 minutes, and sends them. Both leave out hidden columns and columns that match `PERSONAL`.
- The schema route (`GET /api/v1/sources/:id/schema`) is open to a viewer for column names and types. Raw values reach a person only through `samples`, for an `editor` or an `admin`, and only while `includeSamples` is on.
- A CSV source is a table in the sandbox schema read by the PostgreSQL adapter. The CSV loader trims header labels only, so a trailing space in a cell survives. "Replace file" (`PUT /api/v1/sources/:id/csv`) already drops the cache entry of the source (`quality-signals`).

## Goals / Non-Goals

Goals: find groups of raw values that differ only in case, white space or Unicode form; keep them server-side with their counts; make them readable by the roles that may see values.

Non-goals: any merge, any screen or text, any model use, any synonym (Kiev and Київ), any eval. See the proposal.

## Decisions

### 1. Code only, and `PERSONAL` does not apply

Quote of the owner's decision, 2026-11-16: profiling runs in code and sends nothing to the model, so the `PERSONAL` name block does not apply to it. Only hidden columns (`redactColumns`, the hidden-columns setting and the default pattern) are excluded. So `city`, `name`, `email` and the like are read, which is the point of the feature (`city` is the example). The block stays for everything the model receives (`category-values`, `samples`), and part 4 will allow only `city` there.

### 2. Normalization

`key(v) = v.normalize("NFKC").replace(/[\s  -   　﻿]+/gu, " ").trim().toLowerCase()`, in that order. In the spec the white space is every character with the Unicode `White_Space` property plus U+FEFF; `toLowerCase()` is locale independent (no `toLocaleLowerCase`). A value whose key is empty is left out (a blank cell is not a variant of anything). Two raw values are the same value when they are the same string. `Kiev` and `Київ` have different keys and are not grouped; that needs a synonym list (part 4).

### 3. Which columns and what bounds

The column choice is the one of the category values (logical type `text`, not hidden) minus the `PERSONAL` block (decision 1), minus a column that the catalog says is unique (nothing can repeat). Views are not read (as in the data checks). The numbers come from the existing caps (the 100 000 rows and the 2 second statement of the data checks, the 40 tables of the data checks, the 10 second total of the distinct counts) with two new ones the category values did not need, because variants live in columns with many more values than 20:

| Bound | Value |
|---|---|
| Tables read, in schema order | 40 |
| Text columns per table, in schema order | 20 |
| Rows read per column (non-null) | 100 001 (more than 100 000 sets `partial: true`) |
| Distinct raw values per column | 1 000 (a 1 001st skips the column) |
| Longest raw value | 100 characters (a longer one skips the column: free text, not a category) |
| Statement time | 2 seconds each; 10 seconds in all |
| Groups kept per column | 50, largest first; more sets `more: true` |
| Values kept per group | 20, largest first; more sets `more: true` on the group |

One read per column: `SELECT v, count(*) FROM (SELECT <col> AS v FROM <table> WHERE <col> IS NOT NULL LIMIT 100001) s GROUP BY v LIMIT 1001`, in the read-only introspection transaction (PostgreSQL in its own savepoint). MySQL and MariaDB group by `CAST(v AS BINARY)` and decode it as UTF-8, because their case-insensitive and pad-space collations would merge `Kyiv`, `kyiv` and `Kyiv ` before the code sees them. A failed or timed-out column is skipped and the introspection does not fail. Grouping by key is done in code.

Limit: a PostgreSQL column with a nondeterministic collation may merge raw values in `GROUP BY`; such a column simply shows fewer variants. Accepted.

### 4. What is kept and its order

Per group: `name` (suggested name: the raw value with the most rows, tie: first in UTF-8 byte order), `rows` (the sum over all its raw values, also those cut by the 20-value cap), and `values`: `{ value, rows }` with the raw string exactly as stored. Groups are ordered by `rows` descending, then `name` by bytes; values the same way. Raw strings are kept as stored so that a difference nobody can see (a trailing space, an NBSP) stays visible to a later screen.

### 5. Where it lives

In `SignalCache`, as a second part of the entry of the source (decision: the same cache, so the same time to live (5 minutes), key (hidden list and defaults), cap (200 sources) and invalidation: source changed, CSV replaced, source deleted, schema refresh, and the settings that clear everything). Storing one part keeps the other. The variants part is never merged onto a schema that builds a prompt (`apply` copies the data-check fields only). It is in memory, never stored, never logged.

### 6. The API

`GET /api/v1/sources/:id/schema?variants=1`. The column gets `variants: { groups: VariantGroup[]; more?: true; partial?: true }` with `VariantGroup = { name: string; rows: number; values: { value: string; rows: number }[]; more?: true }`. A column without a group has no `variants`. Only `1` is accepted (`variants=0` or absent is today's answer; any other value is `400` `invalid_request` at `/variants`). Role: `editor` or `admin` (a `viewer` gets `403` `forbidden`), the same role as `samples`, because the answer holds raw values. It does not depend on `includeSamples`, `categoryValues` or `qualitySignals`: those are switches for what the model receives, and this goes to a person who may already open View data. (Owner decision needed: see Open Questions.) The plain schema route drops the entry of the source as today (the refresh); `variants=1` reads a fresh variants part when there is one and does not drop, otherwise it computes it and stores it. A screen that wants a refresh calls the plain route and then `variants=1`.

I chose a query parameter on the existing route over a new route so that the column's variants sit where the column is, and the plain answer, which a viewer may call and `The schema route does not return relations` fixes to its keys, is unchanged.

### 7. Scoping of `quality-signals`

"No value ... SHALL be read into the result" and "the cache holds only the data-check fields ... never a value" stay as rules of the data checks. The two requirements are MODIFIED to say so and to point at the separate variants field and cache part. The signals stay value-free; the variants never go to the model.

### 8. The model receives nothing

`SchemaInput`, the prompt builder, `toSourceSchema` and every call that builds a prompt (`generate`, `edit`, `chat`) never pass `variants` to `introspect`, and `SchemaInput` does not accept the field. A scenario compares prompt text byte for byte.

## Open Questions (for the owner)

1. Role and switches of the read: editor and admin, independent of `includeSamples`. Alternative: also require `includeSamples`, which would hide the feature on a default installation (the default is off). I took the first.
2. Whether `PERSONAL` columns (names, emails) should be read for variants is decided (decision 1); the later screens may still want a confirmation text for those columns. The designer's call.
3. The numbers of decision 3 are proposals.
