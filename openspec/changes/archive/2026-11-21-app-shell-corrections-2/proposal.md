## Why

The Sources page counted "Used in <n> dashboards" in the browser from the first page (limit 200) of `GET /api/v1/dashboards`: wrong for a source with more dashboards than that, and one request too many.

## What Changes

- `GET /api/v1/sources` answers `dashboardCount` per source, from one `GROUP BY source_id` query.
- The Sources page reads it and no longer requests the dashboards list.
- Modifies "A source card" of `app-shell` (`source-screens`, not yet archived); adds a requirement to `sources-api`.

## Capabilities

### Modified Capabilities

- `source-screens` (of `app-shell`): "A source card".

### New Requirements

- `sources-api`: "A source lists how many dashboards use it".
