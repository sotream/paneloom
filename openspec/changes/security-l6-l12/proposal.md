## Why

Security audit L6 and L12.

- L6: building a repair prompt rebuilt the whole message list for every table count and issue count, which blocked the event loop for seconds on a wide schema. The sizes are now computed once. The prompt text is byte for byte the same, so no spec changes.
- L12: the dashboard, version and token lists answered every row, and a dashboard's versions grew without limit.

## What changes

- `GET /api/v1/dashboards`, `GET /api/v1/dashboards/:id/versions` and `GET /api/v1/tokens` take `limit` (1 to 200, default 200) and `offset`, and answer `next` (the offset of the next page, or `null`).
- A dashboard keeps its newest 500 versions; writing a newer one deletes the oldest.
- The frontend does not page yet: it shows the first 200 rows of each list.

## Impact

Capabilities `dashboards-api`, `dashboard-versions` and `api-tokens` (one ADDED requirement each). The answers gain a `next` field; a list of 200 or fewer rows is otherwise unchanged. Versions older than the newest 500 of a dashboard are no longer reachable.
