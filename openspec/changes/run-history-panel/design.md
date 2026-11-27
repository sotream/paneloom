## Context

Issue #746 (designer). The Figma components are `RunRow`, `RunGroup` and `RunTag`, and the screens are in the frame "Run history & Activity — screens". The API is `jobs-api`:

- `GET /alerts/{id}/runs` and `GET /reports/{id}/runs` answer `{ runs, next }`, newest first, paged by `limit` (1 to 200) and `offset`. There is no `before`. At most 100 runs are kept per job (`RUNS_KEPT` in `packages/backend/src/jobs/runs.ts`).
- Reading them needs `edit` on the job's dashboard. The Monitoring list shows only those jobs.

## Decisions

1. **Two read-only fields, nothing else.** Most words come from what the runs list, the job view (`stateSince`, `lastValue`, `nextRunAt`, `recipients`, `webhookIds`, `renotifyMinutes`, `lastRun`) and `GET /webhooks` already return. The owner approved two additions on 27 Nov:
   - `deliveries.httpStatus`. The sender already has the answer's status when it classes it `4xx` or `5xx`. It now stores the integer in the same `UPDATE`, through one additive, nullable column.
   - `misfireGraceMinutes` on the report view, read from the configuration (`config.ts` already parses `JOBS_MISFIRE_GRACE`), with no column. The report view is where the panel already reads `lastRun` and `nextRunAt`. Settings would expose it to every page for one sentence.
2. **Paging by `offset`.** The runs list has no `before` cursor, unlike the audit log. With at most 100 runs and 50 a page, two reads cover everything. A run written between the two reads can shift the second page by one row. The client drops duplicates by `id`.
3. **Folding in the browser.** A run is quiet when it is `scheduled`, `ok`, `stateBefore` equals `stateAfter`, and it has no delivery. Two or more consecutive quiet runs on the same local day become one group. Errors, changes, manual runs and anything that sent stay their own rows, because those are what people look for.
4. **`RUNS_KEPT` mirrored.** The frontend cannot import the backend. `job-texts.ts` holds `RUNS_KEPT = 100` with a comment naming the backend constant, and a repository test compares the two literals.
5. **Reuse.** Error texts come from `ERROR_CLASSES`. Channel words come from `channelStatus`, mapping a delivery's `errorClass` to its `class`. The value and condition formatting, the checks and schedule words, and the `sendsToWords` counting are the Monitoring list's functions. Webhook names come from `GET /webhooks`, which editors can read.
6. **Panel semantics.** The panel is a non-modal `dialog`: the list behind it stays usable. Escape and × close it, and focus returns to the row's ⋯ button. Below 480 px the panel takes the full width so it does not overflow.

## Risks

- `channelStatus` was written for test sends. A delivery can also be `dropped` or `pending`, which a test result never is. Its tests gain those two cases.
