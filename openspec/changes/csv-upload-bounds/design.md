## Context

`analyzeCsv` read the whole file into bytes, decoded it into a string (a second copy, up to 2 bytes per character), parsed it into `records` (arrays of cell strings), copied each record into `rows` padded to the header width, and then `inferType` copied each column again with `rows.flatMap`. A quoted cell was built one character at a time and checked after it ended. The loader inserted from `analysis.rows`. All of it was synchronous. The sources of cost were the padding (a `maxCells` is absent: rows and columns were capped, not their product), the per-cell objects, the copies and the late check.

## Decisions

### 1. Streaming, not a Worker (measured)

Two options were weighed: a `worker_threads` Worker with `resourceLimits` (a hard heap ceiling, a free event loop) or a streaming parse (a small footprint).

Streaming removes the cost at its source: the file is held once and no rows are kept, so there is nothing for a ceiling to protect, and a hostile file is refused by the limits in milliseconds. A Worker would still allocate the same structures under a ceiling (the pod would still need that memory), adds a TypeScript-in-a-worker build problem (the worker file must exist as compiled JavaScript next to the module, and the unit tests run the source), copies or transfers the file, and moves the failure from "refused" to "the worker died". The event loop is kept turning by yielding every 2,048 records (`setImmediate`), which the heartbeat test measures. Streaming alone met every number below; a Worker was not needed and is not added. If a future parser feature makes the work CPU-bound for longer than a turn, the Worker is the next step; `scanCsv` is a pure function of bytes and moves into one unchanged.

How it works:

- `records()` is a generator over the file's **bytes** (UTF-8 and windows-1252 are read in place: the delimiter, the quote and the line ends are ASCII in both; a cell is decoded when it is read; UTF-16 is converted once, in 1 MiB slices into one buffer). It checks the cell size while a quoted cell is read (it searches the next quote with `indexOf` and checks the running size before it appends a piece; no quote left means `unterminated_quote` at once), and the row, column and cell counts as records arrive.
- `scanCsv` feeds the records to a `Scanner` that holds the header and one small state object per column (five flags: boolean, bigint, numeric, date, timestamp, set false by the first cell that does not fit) and awaits a turn of the event loop every 2,048 records. It returns the analysis without rows and a `rows()` generator that parses the file again, padded.
- `loadCsv` calls `scanCsv`, then parses again in `rows()` and inserts batches of about 60,000 parameters as before. The second parse costs time (about 0.5 s per 50 MiB), not memory.
- `analyzeCsv` is the same parser with the rows collected. It is for small files and tests and is still synchronous and pure.

### 2. The cell ceiling: 30,000,000

A file within `maxBytes` (52,428,800 bytes) that has no padding can hold at most 26,214,400 cells (a value of one character and a delimiter take two bytes). 30,000,000 is above that, so the ceiling never refuses an ordinary 50 MiB file, and it refuses what is padding: the reviewer's 0.6 MB file has 60,000,000 cells. It is a `limits` field like the others (`maxCells`), checked after each row is read (`rows x header columns`). A file of mostly empty cells ("a,,,,,") at one byte per cell could pass the byte limit and still exceed it; such a file is padding by another name, and the limit can be raised in `limits` by a caller who wants it.

### 3. One load at a time, with a 429

`takeCsvSlot()` is a process-wide flag. The upload takes it after its query is validated and before it reads the body or touches the database, so a second upload answers `429 csv_busy` at once (the unread body is discarded by the server) and creates nothing; the slot is released in a `finally`. `429` and not `503` because `503` already means `csv_disabled` for this route and the frontend maps it that way; `429` already has a generic "wait and try again" mapping, and the code `csv_busy` lets the frontend say what is happening. A client that stalls its body holds the slot until the server's request timeout ends the request; the upload is admin only. The future replace route calls `takeCsvSlot()` too (the replace-csv-source design says "up to 50 MiB in memory"; with this change it is up to about 200 MiB at a peak, one at a time per replica). Its preview calls `scanCsv`, which is what its `previewCsv` was specified as (a thin export over `analyzeCsv`): the same limits and codes, without rows.

### 4. Reading the stream

`readInput` still collects the chunks and joins them: two copies of the file for a moment (the chunks and the join) before the chunks are freed. That is the peak (about 100 MiB) with a 50 MiB file; it is not removed here (it would need the parser to read from chunks). The decoded text no longer exists, which was the third copy.

### 5. Memory and the k8s limit: 256Mi stays

Measured in a container (`node:24-bookworm-slim`, the Dockerfile's base, `--memory=256m --memory-swap=256m`, the real service built from this change, cgroup `memory.peak` after each request, no OOM kill):

| Request | Peak (service alone: 48 MiB) |
| --- | --- |
| 2 MB padded file | 50 MiB |
| 5 MiB quoted cell | 54 MiB |
| 50 MiB, unterminated quote | 150 MiB |
| 8 MiB ordinary file | 150 MiB |
| 50 MiB ordinary file (UTF-8) | 170 MiB |
| 50 MiB windows-1252 | 167 MiB |
| 50 MiB UTF-16LE | 197 MiB |

An earlier draft of this change that still decoded the file to one string was OOM-killed by the 50 MiB windows-1252 file in the same container; reading bytes in place removed that copy. The limit stays 256Mi (a documented cap of 50 MiB fits with about 60 MiB to spare); a comment in the manifest says so.

### 6. The test method

The memory and time tests run in the test process: a 5 ms timer records the longest gap between ticks (an event loop that is not blocked) and the highest `heapUsed + external` (the file as bytes is external memory), relative to the value before the work. The ceilings are far below the old cost (64, 32 and 128 MiB for the three hostile inputs against 0.6 to 1.7 GB; 100 and 160 MiB for the ordinary files) and far above the new one (a few MiB, plus the input), so the tests do not flake on a loaded machine, and they fail on the old code. The gap ceiling is 400 ms (healthy: a few ms). The service-level test reads the spawned process's RSS and polls `/livez`; its ceiling is loose (300 MiB; the host's RSS keeps freed pages) and the pod fit above was measured in the container, not asserted in CI.

## Risks

- **Two parses** of the file in `loadCsv` (about 0.5 s per 50 MiB more CPU).
- **Cells are decoded one by one** (`Buffer.toString` per cell; windows-1252 cells with bytes 0x80 to 0x9F use `TextDecoder`): a file of tiny cells costs more CPU than slicing a string; the event loop still turns.
- **A UTF-16 file** is converted once (up to 1.5 times its size as UTF-8, in one buffer); the 50 MiB case peaked at 197 MiB above.
- **The slot is per process**: two replicas load two files at once (each within its own memory).
