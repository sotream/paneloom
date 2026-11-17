## 1. Loader

- [x] 1.1 `records()` over bytes: cell size checked while a quoted cell is read, unterminated quote found by one search, columns, rows and cells checked as records arrive
- [x] 1.2 `maxCells` limit (30,000,000) and the `csv_too_many_cells` code; `DataError` list 30
- [x] 1.3 `Scanner` with per-column type state; `scanCsv` (event-loop turn every 2,048 records) and `rows()`; `analyzeCsv` on the same parser
- [x] 1.4 `loadCsv` inserts from `rows()` in batches; UTF-8 and windows-1252 read in place, UTF-16 converted in slices
- [x] 1.5 Export `scanCsv` and `CsvScan`

## 2. Service and frontend

- [x] 2.1 `takeCsvSlot()` and `429 csv_busy` on `POST /api/v1/sources/csv`; 429 in the OpenAPI document
- [x] 2.2 `csvReasonText.csv_too_many_cells` and the `csv_busy` message in `csvFailure`

## 3. Tests

- [x] 3.1 `packages/data/test/csv-bounds.test.ts`: the 2 MB / 200-column file, the 5 MiB cell, doubled quotes, the 50 MiB unterminated quote, an ordinary 8 MiB and 50 MiB file, windows-1252 and UTF-16 (memory and heartbeat)
- [x] 3.2 `csv.test.ts` (defaults, cells), `package.test.ts` (30 codes, `scanCsv`), the data integration tests (50 MiB stream, padded file)
- [x] 3.3 Backend: the one-slot unit test, `csv-bounds.integration.test.ts`, the concurrent upload and the padded file in `api.integration.test.ts`; frontend `csv-messages.test.ts`

## 4. Docs and closing

- [x] 4.1 `docs/install.md`, `security.md`, `api.md`, `operations.md`, `data-sources.md`, `threat-model.md`, `CHANGELOG.md`, the k8s comment
- [x] 4.2 `pnpm check`, `pnpm build`, the data and backend integration tests; the 256Mi container measurement
