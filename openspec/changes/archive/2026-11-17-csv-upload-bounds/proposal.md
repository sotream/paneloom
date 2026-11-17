## Why

Security audit finding M1 (CONFIRMED, severity medium): "CSV upload exhausts memory and blocks the event loop."

> The whole file sits in memory twice. Short rows are padded to the header width. Type inference copies each column again. A quoted cell is built one character at a time, and its size limit is checked only after the cell is complete. All of this runs synchronously.

Measured by the reviewer on the code of `0236919`:

| Upload | Result |
| --- | --- |
| 200-column header plus `a\n` rows, 0.6 MB | 658 MB heap, 9.9 s blocked |
| Same shape, 2 MB | Node out of memory at a 1 GB heap |
| One 5 MiB quoted cell | 912 MiB |
| 50 MiB file, one unterminated quote | 1.7 GB, 12.5 s blocked |
| Ordinary 8 MiB CSV | 230 MiB |

`deploy/k8s/deployment.yaml` limits memory to 256Mi, so even a legitimate upload near the documented 50 MiB cap kills the pod. The upload is admin only, but in `token` mode that is anyone with the shared token. The `replace-csv-source` spec assumes "up to 50 MiB in memory", which understates the cost by 10 to 1000 times.

The owner's decisions of 2026-11-17, relayed by the lead:

1. Enforce the cell-size limit inside the quoted-cell loop.
2. Cap rows times columns (a cell-count ceiling; a number that keeps the ordinary 50 MiB file working but bounds the padding amplification; documented with the other limits).
3. Stream the parse, or run it in a `worker_threads` Worker with `resourceLimits`; choose by measuring and say why.
4. Allow one upload (and one replace) at a time per replica, with a clear `csv_busy` answer for the other; document it.
5. A test with the reviewer's inputs (2 MB / 200 columns, the unterminated quote), generated in the test, asserting a memory ceiling that fits 256Mi and no long event-loop block; an ordinary 8 MiB CSV still loads.
6. Bring the k8s memory limit and the documented upload cap into line (prefer making the code fit).

## What Changes

- **Cell size** is checked while a quoted cell is read (a cell is refused as soon as it passes `maxCellBytes`), and an unterminated quote is found by one search, not built.
- **New limit `maxCells`** (rows times header columns, padding included), default 30,000,000, error `csv_too_many_cells` (a new `DataError` code, 29 to 30).
- **Streaming parse, no worker** (see design): `scanCsv` analyses the file with O(columns) state and `loadCsv` inserts from a second pass in batches, so rows and padding are never held. The file is held once (UTF-8 and windows-1252 are parsed in place as bytes), and the event loop gets a turn every 2,048 records. `analyzeCsv` is kept (all rows, for small files and tests) and `scanCsv` is exported next to it.
- **One CSV load at a time per replica**: `takeCsvSlot()`, `429 csv_busy` for the second upload, released in a `finally`. The future replace route takes the same slot.
- **Frontend**: plain-language messages for `csv_too_many_cells` and `csv_busy` (`csvReasonText`, `csvFailure`).
- **Docs**: `docs/install.md`, `docs/security.md`, `docs/api.md`, `docs/operations.md`, `docs/data-sources.md`, `docs/threat-model.md`, `CHANGELOG.md`; the k8s manifest keeps 256Mi with a comment (the 50 MiB file fits, measured).
- **Tests**: the reviewer's inputs and an ordinary 8 and 50 MiB file in `packages/data/test/csv-bounds.test.ts`; a 50 MiB stream load and a padded file in the data integration tests; the service-level checks in `packages/backend/test/csv-bounds.integration.test.ts`; the one-slot test.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `csv-loader`: "Limits" (the `maxCells` limit and the in-loop cell check); adds "Bounded memory and time" (`scanCsv`, batches, event-loop turns).
- `data-package`: "DataError" (the new code, 30 codes).
- `sources-api`: adds "One CSV upload at a time".

## Impact

- `packages/data` (`csv/analyze.ts`, `csv/load.ts`, `errors.ts`, `index.ts`), `packages/backend` (`api/sources.ts`, `api/openapi.ts`), `packages/frontend` (`messages.ts`), tests, docs. No migration, no new dependency, no change to the API's success shape.

## Out of scope

- The replace-CSV route (`replace-csv-source`; it is not built). It should take the same slot and call `scanCsv` for its preview; see design.
- A true streaming parser over chunks (the file is still held once, as bytes); a `COPY` insert; a limit on the number of CSV sources.
